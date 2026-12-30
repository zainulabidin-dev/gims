/**
 * Legacy migration helpers (pure transforms, unit-testable).
 *
 * The previous GIMS version stored generic documents in Mongo collections
 * named gims_students / gims_teachers / gims_courses / gims_invoices /
 * gims_attendance (and a plain `invoices` collection may exist from other
 * tooling). On startup the Mongo store imports those records into the new
 * domain collections idempotently — insert-missing by id, never deleting
 * or overwriting the legacy collections or any existing domain record.
 */

const classIdFor = (classGroup) => (classGroup ? `cls-${String(classGroup).toLowerCase()}` : null);

export function legacyStudent(doc, index = 0) {
  return {
    ...doc,
    id: doc.id || doc._id,
    rollNumber: doc.rollNumber || `GIMS-${1001 + index}`,
    classId: doc.classId || classIdFor(doc.classGroup),
    guardianName: doc.guardianName || '',
    guardianPhone: doc.guardianPhone || '',
    address: doc.address || '',
    demo: Boolean(doc.demo),
  };
}

export function legacyTeacher(doc) {
  return { ...doc, id: doc.id || doc._id, demo: Boolean(doc.demo) };
}

export function legacyCourse(doc) {
  return {
    ...doc,
    id: doc.id || doc._id,
    classId: doc.classId || classIdFor(doc.classGroup),
    status: doc.status || 'active',
    demo: Boolean(doc.demo),
  };
}

/** Legacy invoice { amount, status: paid|unpaid, paidAt } -> fee invoice + payment. */
export function legacyInvoice(doc) {
  const total = Number(doc.total ?? doc.amount ?? 0);
  const paid = doc.status === 'paid';
  const paidAmount = doc.paidAmount !== undefined ? Number(doc.paidAmount) : paid ? total : 0;
  const invoice = {
    ...doc,
    id: doc.id || doc._id,
    subtotal: Number(doc.subtotal ?? total),
    discount: Number(doc.discount ?? 0),
    fine: Number(doc.fine ?? 0),
    total,
    amount: total,
    paidAmount,
    balance: Math.max(0, total - paidAmount),
    status:
      doc.status === 'void'
        ? 'void'
        : paidAmount >= total && total > 0
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'unpaid',
    notes: doc.notes || '',
    demo: Boolean(doc.demo),
  };
  const payment =
    paidAmount > 0
      ? {
          id: `pay-${invoice.id}`,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          amount: paidAmount,
          method: 'other',
          reference: 'Migrated legacy payment',
          receiptNumber: `RCPT-MIG-${invoice.id}`,
          paidAt: doc.paidAt || doc.issuedAt || '',
          recordedBy: 'migration',
          demo: Boolean(doc.demo),
        }
      : null;
  return { invoice, payment };
}

export function legacyAttendance(doc) {
  return {
    ...doc,
    id: doc.id || doc._id,
    courseId: doc.courseId || null,
    classId: doc.classId || null,
    note: doc.note || '',
    demo: Boolean(doc.demo),
  };
}

/** Class record implied by a legacy classGroup label, if not already present. */
export function classFromGroup(classGroup, sample = {}) {
  if (!classGroup) return null;
  return {
    id: classIdFor(classGroup),
    name: classGroup,
    program: sample.program || '',
    section: String(classGroup).slice(-1),
    year: sample.year || 1,
    capacity: 40,
    status: 'active',
    demo: Boolean(sample.demo),
  };
}
