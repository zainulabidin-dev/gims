import { useState } from 'react';
import { api } from '../lib/api.js';
import { formatDate, formatMoney, todayISO } from '../lib/format.js';
import { useResource } from '../hooks/useResource.js';
import EntityForm from '../components/EntityForm.jsx';
import SearchBar from '../components/SearchBar.jsx';
import StatCard from '../components/StatCard.jsx';
import { FeeDonut } from '../components/Charts.jsx';
import { EmptyState, ErrorState, Loading, StatusPill } from '../components/States.jsx';

export default function FeesView() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const invoices = useResource(() => api.invoices({ q, status }), [q, status]);
  const all = useResource(() => api.invoices());
  const students = useResource(() => api.students({ status: 'active' }));

  const collected = (all.data || []).filter((i) => i.status === 'paid').reduce((s, i) => s + i.amount, 0);
  const outstanding = (all.data || []).filter((i) => i.status === 'unpaid').reduce((s, i) => s + i.amount, 0);
  const overdueCount = (all.data || []).filter((i) => i.overdue).length;

  const fields = [
    {
      name: 'studentId', label: 'Student', type: 'select', wide: true,
      options: (students.data || []).map((s) => ({ value: s.id, label: `${s.name} — ${s.classGroup}` })),
    },
    { name: 'title', label: 'Invoice title', wide: true, placeholder: 'Semester tuition fee' },
    { name: 'amount', label: 'Amount (PKR)', type: 'number', min: 1 },
    { name: 'dueDate', label: 'Due date', type: 'date', default: todayISO() },
  ];

  async function refresh(message) {
    setNotice(message);
    invoices.reload();
    all.reload();
  }

  async function pay(invoice) {
    await api.payInvoice(invoice.id);
    refresh(`Marked paid: ${invoice.title} (${formatMoney(invoice.amount)}).`);
  }

  async function remove(invoice) {
    if (!window.confirm(`Delete invoice "${invoice.title}" for ${invoice.studentName}?`)) return;
    await api.deleteInvoice(invoice.id);
    refresh('Invoice deleted.');
  }

  const { data, error, loading } = invoices;
  return (
    <div className="view">
      <section className="panel fee-overview">
        <FeeDonut collected={collected} outstanding={outstanding} />
        <div className="stat-grid stat-grid--compact fee-overview__stats">
          <StatCard label="Collected" value={formatMoney(collected)} />
          <StatCard label="Outstanding" value={formatMoney(outstanding)} />
          <StatCard label="Overdue invoices" value={overdueCount} accent={overdueCount > 0} />
        </div>
      </section>

      <div className="view__head">
        <SearchBar
          value={q} onChange={setQ} placeholder="Search student, title or class…"
          filter={status} onFilter={setStatus} filterLabel="Filter by status"
          options={[
            { value: '', label: 'All invoices' },
            { value: 'paid', label: 'Paid' },
            { value: 'unpaid', label: 'Unpaid' },
            { value: 'overdue', label: 'Overdue' },
          ]}
        />
        <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>+ New invoice</button>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && !data ? <Loading label="Loading invoices…" />
        : error ? <ErrorState message={error} onRetry={invoices.reload} />
          : !data?.length ? <EmptyState title="No invoices found" hint="Try a different filter, or create a new invoice." />
            : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th scope="col">Invoice</th><th scope="col">Student</th><th scope="col">Amount</th><th scope="col">Due</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {data.map((invoice) => (
                      <tr key={invoice.id}>
                        <td><strong>{invoice.title}</strong><span className="cell-sub">Issued {formatDate(invoice.issuedAt)}</span></td>
                        <td>{invoice.studentName}<span className="cell-sub">{invoice.classGroup}</span></td>
                        <td>{formatMoney(invoice.amount)}</td>
                        <td>{formatDate(invoice.dueDate)}</td>
                        <td><StatusPill status={invoice.status} overdue={invoice.overdue} /></td>
                        <td className="row-actions">
                          {invoice.status === 'unpaid' && (
                            <button type="button" className="btn btn--primary btn--small" onClick={() => pay(invoice)}>Mark paid</button>
                          )}
                          <button type="button" className="btn btn--danger btn--small" onClick={() => remove(invoice)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      {creating && (
        <EntityForm
          title="New invoice" fields={fields} submitLabel="Create invoice"
          onSubmit={async (values) => { await api.createInvoice(values); refresh('Invoice created.'); }}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
