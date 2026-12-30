import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { api, normalizeList, unwrap } from '../services/api.js';
import { useAuth } from '../app/AuthContext.jsx';
import { useFeedback } from '../app/FeedbackContext.jsx';
import { useDebounced, useResource } from '../hooks/useResource.js';
import { useListParams } from '../hooks/useListParams.js';
import {
  Badge,
  DetailList,
  DownloadLink,
  EmptyState,
  ErrorState,
  FormModal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  SortSelect,
} from '../components/ui.jsx';
import { formatDate, formatMoney, idOf, titleCase, todayISO } from '../lib/format.js';
import { SummaryPanel } from './PeoplePages.jsx';

const FEE_STATUS = ['unpaid', 'partial', 'paid', 'overdue'].map((value) => ({ value, label: titleCase(value) }));

function invoiceStatus(invoice) {
  return invoice.overdue && invoice.status !== 'paid' ? 'overdue' : invoice.status;
}

function useStudents(enabled) {
  const { data } = useResource(
    async () => (enabled ? normalizeList(await api.students.list({ pageSize: 100, sort: 'name' })).data : []),
    [enabled],
  );
  return data || [];
}

function invoiceFields(students, { editing = false } = {}) {
  return [
    ...(editing
      ? []
      : [
          {
            name: 'studentId',
            label: 'Student',
            type: 'select',
            required: true,
            options: students.map((s) => ({
              value: idOf(s),
              label: `${s.name}${s.rollNumber ? ` (${s.rollNumber})` : ''}`,
            })),
            placeholder: students.length ? 'Select student' : 'No students available',
          },
        ]),
    { name: 'title', label: 'Invoice title', required: true, placeholder: 'e.g. Spring semester tuition' },
    { name: 'subtotal', label: 'Subtotal (PKR)', type: 'number', min: 0, step: 1, required: true },
    {
      name: 'discount',
      label: 'Discount (PKR)',
      type: 'number',
      min: 0,
      step: 1,
      defaultValue: 0,
      validate: (value, values) =>
        Number(value) > Number(values.subtotal || 0) + Number(values.fine || 0)
          ? 'Discount cannot be more than subtotal plus fine.'
          : null,
    },
    { name: 'fine', label: 'Fine (PKR)', type: 'number', min: 0, step: 1, defaultValue: 0 },
    { name: 'issuedAt', label: 'Issued on', type: 'date', defaultValue: todayISO() },
    {
      name: 'dueDate',
      label: 'Due date',
      type: 'date',
      required: true,
      validate: (value, values) =>
        values.issuedAt && value < values.issuedAt ? 'Due date cannot be before the issued date.' : null,
    },
  ];
}

function paymentFields(balance) {
  return [
    {
      name: 'amount',
      label: 'Amount received (PKR)',
      type: 'number',
      min: 1,
      step: 1,
      required: true,
      defaultValue: balance > 0 ? balance : '',
      help: balance > 0 ? `Outstanding balance is ${formatMoney(balance)}. Part payments are allowed.` : undefined,
      validate: (value) =>
        balance > 0 && Number(value) > balance
          ? `Amount cannot be more than the outstanding balance (${formatMoney(balance)}).`
          : null,
    },
    {
      name: 'method',
      label: 'Payment method',
      type: 'select',
      defaultValue: 'cash',
      options: ['cash', 'bank', 'card', 'online', 'other'].map((value) => ({ value, label: titleCase(value) })),
    },
    { name: 'paidAt', label: 'Paid on', type: 'date', defaultValue: todayISO() },
    { name: 'reference', label: 'Reference / note' },
  ];
}

export function FeesPage() {
  const { isAdmin, isStudent } = useAuth();
  const { toast, confirm } = useFeedback();
  const list = useListParams({ defaultSort: 'dueDate', defaultOrder: 'asc' });
  const debouncedQ = useDebounced(list.q);
  const [formState, setFormState] = useState(null); // {mode, record} | {mode:'pay', record}
  const students = useStudents(isAdmin);
  const status = list.filter('status');

  const { data, error, errorStatus, loading, reload } = useResource(
    async () => normalizeList(await api.feeInvoices.list(list.apiParams({ q: debouncedQ, status }))),
    [debouncedQ, status, list.page, list.sort, list.order],
  );

  async function handleDelete(invoice) {
    const ok = await confirm({
      title: `Delete invoice for ${invoice.studentName || 'this student'}?`,
      message: 'The invoice and its payment record will be removed.',
      confirmLabel: 'Delete invoice',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.feeInvoices.remove(idOf(invoice));
      toast('Invoice deleted.');
      reload();
    } catch (err) {
      toast(err.message || 'Could not delete the invoice.', 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Fees"
        subtitle={
          isStudent ? 'Your invoices, balances and receipts.' : 'Search by student, roll number or invoice status.'
        }
        actions={
          <>
            {!isStudent && <DownloadLink href={api.feesCsvUrl({ q: debouncedQ, status })}>Export CSV</DownloadLink>}
            {isAdmin && (
              <button type="button" className="btn btn--primary" onClick={() => setFormState({ mode: 'create' })}>
                <Plus size={18} aria-hidden /> New invoice
              </button>
            )}
          </>
        }
      />
      <div className="toolbar">
        <SearchInput
          label="Search fee invoices"
          placeholder="Student, roll number, invoice title…"
          value={list.q}
          onChange={list.setQ}
        />
        <Select
          label="Status"
          value={status}
          onChange={(v) => list.setFilter('status', v)}
          options={FEE_STATUS}
          allLabel="All statuses"
        />
        <SortSelect
          value={{ sort: list.sort, order: list.order }}
          onChange={list.setSort}
          options={[
            { sort: 'dueDate', order: 'asc', label: 'Due date (soonest)' },
            { sort: 'dueDate', order: 'desc', label: 'Due date (latest)' },
            { sort: 'total', order: 'desc', label: 'Amount (highest)' },
            { sort: 'issuedAt', order: 'desc', label: 'Recently issued' },
          ]}
        />
      </div>
      {loading && <Skeleton rows={8} label="Loading fee invoices" />}
      {!loading && error && <ErrorState message={error} status={errorStatus} onRetry={reload} />}
      {!loading && !error && data?.data.length === 0 && (
        <EmptyState title="No invoices found" message="Try a different search or status." />
      )}
      {!loading && !error && data?.data.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Student</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Balance</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.data.map((invoice) => (
                  <tr key={idOf(invoice)}>
                    <td data-label="Invoice">
                      <Link className="table__link" to={`/fees/${idOf(invoice)}`}>
                        {invoice.title || 'Fee invoice'}
                      </Link>
                      <small className="table__sub">Issued {formatDate(invoice.issuedAt)}</small>
                    </td>
                    <td data-label="Student">
                      {invoice.studentName || '—'}
                      <small className="table__sub">
                        {[invoice.rollNumber, invoice.classGroup].filter(Boolean).join(' · ')}
                      </small>
                    </td>
                    <td data-label="Total" className="num">
                      {formatMoney(invoice.total)}
                    </td>
                    <td data-label="Paid" className="num">
                      {formatMoney(invoice.paidAmount)}
                    </td>
                    <td data-label="Balance" className="num">
                      <strong>{formatMoney(invoice.balance)}</strong>
                    </td>
                    <td data-label="Due">{formatDate(invoice.dueDate)}</td>
                    <td data-label="Status">
                      <Badge value={invoiceStatus(invoice)} />
                    </td>
                    <td className="table__actions">
                      {isAdmin && Number(invoice.balance) > 0 && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => setFormState({ mode: 'pay', record: invoice })}
                        >
                          <Receipt size={16} aria-hidden /> Record payment
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit invoice ${invoice.title || ''}`}
                            onClick={() => setFormState({ mode: 'edit', record: invoice })}
                          >
                            <Pencil size={18} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            aria-label={`Delete invoice ${invoice.title || ''}`}
                            onClick={() => handleDelete(invoice)}
                          >
                            <Trash2 size={18} aria-hidden />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={data.pagination} onPage={list.setPage} />
        </>
      )}
      {formState?.mode === 'pay' && (
        <FormModal
          title={`Record payment — ${formState.record.studentName || 'invoice'}`}
          fields={paymentFields(Number(formState.record.balance) || 0)}
          submitLabel="Record payment"
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            await api.recordPayment(idOf(formState.record), values);
            toast('Payment recorded.');
            reload();
          }}
        />
      )}
      {formState && formState.mode !== 'pay' && (
        <FormModal
          title={formState.mode === 'create' ? 'New fee invoice' : 'Edit invoice'}
          fields={invoiceFields(students, { editing: formState.mode === 'edit' })}
          initial={
            formState.record
              ? {
                  ...formState.record,
                  issuedAt: formState.record.issuedAt?.slice(0, 10),
                  dueDate: formState.record.dueDate?.slice(0, 10),
                }
              : {}
          }
          submitLabel={formState.mode === 'create' ? 'Create invoice' : 'Save changes'}
          onClose={() => setFormState(null)}
          onSubmit={async (values) => {
            if (formState.mode === 'create') await api.feeInvoices.create(values);
            else await api.feeInvoices.update(idOf(formState.record), values);
            toast(formState.mode === 'create' ? 'Invoice created.' : 'Invoice updated.');
            reload();
          }}
        />
      )}
    </>
  );
}

export function FeeDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [modal, setModal] = useState(null); // 'pay' | 'edit'
  const { data, error, errorStatus, loading, reload } = useResource(async () => {
    const detail = unwrap(await api.feeInvoices.get(id));
    const invoice = detail?.invoice || detail;
    let payments = detail?.payments || invoice?.payments || null;
    if (!payments) {
      try {
        payments = normalizeList(await api.invoicePayments(id)).data;
      } catch {
        payments = [];
      }
    }
    return { invoice, payments };
  }, [id]);
  const invoice = data?.invoice;
  const payments = data?.payments || [];

  if (loading) return <Skeleton rows={8} label="Loading invoice" />;
  if (error) return <ErrorState message={error} status={errorStatus} onRetry={reload} />;
  if (!invoice) return <EmptyState title="Invoice not found" />;

  return (
    <>
      <PageHeader
        title={invoice.title || 'Fee invoice'}
        subtitle={[invoice.studentName, invoice.rollNumber && `Roll ${invoice.rollNumber}`, invoice.classGroup]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <DownloadLink href={api.downloadUrl(`/api/reports/fee-invoices/${id}/receipt.pdf`)}>
              Receipt PDF
            </DownloadLink>
            {invoice.studentId && (
              <DownloadLink href={api.downloadUrl(`/api/reports/students/${invoice.studentId}/fee-statement.pdf`)}>
                Fee statement
              </DownloadLink>
            )}
            {isAdmin && Number(invoice.balance) > 0 && (
              <button type="button" className="btn btn--primary" onClick={() => setModal('pay')}>
                <Receipt size={18} aria-hidden /> Record payment
              </button>
            )}
            {isAdmin && (
              <>
                <button type="button" className="btn btn--ghost" onClick={() => setModal('edit')}>
                  <Pencil size={18} aria-hidden /> Edit
                </button>
                <button
                  type="button"
                  className="btn btn--danger-ghost"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Delete this invoice?',
                      message: 'The invoice and its payment record will be removed.',
                      confirmLabel: 'Delete invoice',
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await api.feeInvoices.remove(id);
                      toast('Invoice deleted.');
                      navigate('/fees');
                    } catch (err) {
                      toast(err.message || 'Could not delete.', 'error');
                    }
                  }}
                >
                  <Trash2 size={18} aria-hidden /> Delete
                </button>
              </>
            )}
          </>
        }
      />
      <div className="dashboard-grid">
        <section className="panel" aria-label="Invoice details">
          <div className="panel__head">
            <h2>Invoice</h2>
            <Badge value={invoiceStatus(invoice)} />
          </div>
          <DetailList
            items={[
              {
                label: 'Student',
                value: invoice.studentId ? (
                  <Link className="table__link" to={`/students/${invoice.studentId}`}>
                    {invoice.studentName}
                  </Link>
                ) : (
                  invoice.studentName
                ),
              },
              { label: 'Roll number', value: invoice.rollNumber },
              { label: 'Class', value: invoice.classGroup },
              { label: 'Issued', value: invoice.issuedAt ? formatDate(invoice.issuedAt) : null },
              { label: 'Due date', value: invoice.dueDate ? formatDate(invoice.dueDate) : null },
            ]}
          />
        </section>
        <SummaryPanel
          title="Amounts"
          summary={{
            subtotal: invoice.subtotal,
            discount: invoice.discount,
            fine: invoice.fine,
            total: invoice.total,
            paidAmount: invoice.paidAmount,
            balance: invoice.balance,
          }}
        />
      </div>
      <section className="panel" aria-labelledby="invoice-payments">
        <div className="panel__head">
          <h2 id="invoice-payments">Payments</h2>
        </div>
        {payments.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Receipt</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment, i) => (
                  <tr key={idOf(payment) || i}>
                    <td data-label="Date">{formatDate(payment.paidAt || payment.createdAt)}</td>
                    <td data-label="Amount" className="num">
                      {formatMoney(payment.amount)}
                    </td>
                    <td data-label="Method">{titleCase(payment.method || 'cash')}</td>
                    <td data-label="Receipt">{payment.receiptNumber || '—'}</td>
                    <td data-label="Reference">{payment.reference || payment.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No payments yet"
            message={Number(invoice.balance) > 0 ? 'Record the first payment when the student pays.' : undefined}
          />
        )}
      </section>
      {modal === 'pay' && (
        <FormModal
          title={`Record payment — ${invoice.studentName || 'invoice'}`}
          fields={paymentFields(Number(invoice.balance) || 0)}
          submitLabel="Record payment"
          onClose={() => setModal(null)}
          onSubmit={async (values) => {
            await api.recordPayment(id, values);
            toast('Payment recorded. Receipt is ready to download.');
            reload();
          }}
        />
      )}
      {modal === 'edit' && (
        <FormModal
          title="Edit invoice"
          fields={invoiceFields([], { editing: true })}
          initial={{ ...invoice, issuedAt: invoice.issuedAt?.slice(0, 10), dueDate: invoice.dueDate?.slice(0, 10) }}
          submitLabel="Save changes"
          onClose={() => setModal(null)}
          onSubmit={async (values) => {
            await api.feeInvoices.update(id, values);
            toast('Invoice updated.');
            reload();
          }}
        />
      )}
    </>
  );
}
