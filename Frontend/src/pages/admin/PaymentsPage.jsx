import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  IndianRupee,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Select,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';
import { cn } from '../../lib/utils';

const PAYMENT_BADGE = {
  pending: 'warning',
  processing: 'info',
  paid: 'success',
  failed: 'danger',
  refunded: 'neutral',
  partial: 'warning',
};

export function PaymentsPage() {
  const [activeTab, setActiveTab] = useState('transactions');
  const [stats, setStats] = useState(null);
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');

  // Offline Payment Modal
  const [offlineOpen, setOfflineOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    invoiceId: '',
    amount: '',
    paymentMethod: 'cash',
    transactionReference: '',
    notes: '',
    verifyImmediately: true,
  });

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [dashRes, payRes, invRes] = await Promise.all([
        apiClient.get('/payments/dashboard'),
        apiClient.get('/payments', { params: { limit: 100 } }),
        apiClient.get('/payments/invoices'),
      ]);
      setStats(dashRes?.data?.data || null);
      setPayments(Array.isArray(payRes?.data?.data) ? payRes.data.data : []);
      setInvoices(Array.isArray(invRes?.data?.data) ? invRes.data.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pendingInvoices = useMemo(
    () => invoices.filter((inv) => ['pending', 'partial'].includes(inv.paymentStatus)),
    [invoices]
  );

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (statusFilter && p.paymentStatus !== statusFilter) return false;
      if (methodFilter && p.paymentMethod !== methodFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [
          p.transactionReference,
          p.customerId?.name,
          p.serviceRequestId?.requestNumber,
          p.paymentMethod,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      }
      return true;
    });
  }, [payments, statusFilter, methodFilter, search]);

  const handleRecordOffline = async (e) => {
    e.preventDefault();
    setFeedback(null);
    if (!offlineForm.invoiceId || !Number(offlineForm.amount)) {
      setFeedback({ type: 'error', message: 'Select an invoice and enter a valid amount.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/payments/offline', {
        invoiceId: offlineForm.invoiceId,
        amount: Number(offlineForm.amount),
        paymentMethod: offlineForm.paymentMethod,
        transactionReference: offlineForm.transactionReference.trim() || undefined,
        notes: offlineForm.notes.trim(),
        verifyImmediately: offlineForm.verifyImmediately,
      });
      setFeedback({ type: 'success', message: res?.data?.message || 'Offline payment recorded.' });
      setOfflineOpen(false);
      setOfflineForm({ invoiceId: '', amount: '', paymentMethod: 'cash', transactionReference: '', notes: '', verifyImmediately: true });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to record offline payment.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOffline = async (pay, decision) => {
    setFeedback(null);
    try {
      await apiClient.post(`/payments/${pay._id}/verify-offline`, { decision });
      setFeedback({ type: 'success', message: `Offline payment ${decision}.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to update verification.' });
    }
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    setRefunding(true);
    setFeedback(null);
    try {
      await apiClient.post(`/payments/${refundTarget._id}/refund`, {
        amount: Number(refundAmount),
        reason: refundReason.trim(),
      });
      setFeedback({ type: 'success', message: 'Refund processed and invoice updated.' });
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to process refund.' });
    } finally {
      setRefunding(false);
    }
  };

  const handleDownloadInvoicePdf = async (inv) => {
    try {
      const response = await apiClient.get(`/payments/invoices/${inv._id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({ type: 'error', message: err?.message || 'Unable to download invoice PDF.' });
    }
  };

  const exportCsv = () => {
    const header = ['Reference', 'Customer', 'Request', 'Method', 'Amount', 'Currency', 'Status', 'Date'];
    const rows = filteredPayments.map((p) => [
      p.transactionReference || p._id,
      p.customerId?.name || '',
      p.serviceRequestId?.requestNumber || '',
      p.paymentMethod,
      p.amount,
      p.currency || 'INR',
      p.paymentStatus,
      p.paidAt || p.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `proofloop-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedInvoice = pendingInvoices.find((i) => i._id === offlineForm.invoiceId);
  const selectedBalance = selectedInvoice
    ? Number((selectedInvoice.totalAmount - selectedInvoice.paidAmount).toFixed(2))
    : 0;

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Payments &amp; Invoices</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage invoices generated after report approval, verify offline Cash/UPI payments, and process refunds.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} leftIcon={<Download className="h-3.5 w-3.5" />}>
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setOfflineOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Record Offline Payment
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-control border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* 6 Real MongoDB KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="Total Captured Revenue" value={stats ? `₹${stats.totalCapturedRevenue.toFixed(2)}` : '—'} hint="Verified paid transactions" icon={IndianRupee} isLoading={isLoading} />
        <StatCard label="Pending Invoices" value={stats?.pendingPayments ?? 0} hint="Approved invoices awaiting payment" icon={FileText} isLoading={isLoading} />
        <StatCard label="Successful Payments" value={stats?.successfulPayments ?? 0} hint="Captured / verified" icon={CheckCircle2} isLoading={isLoading} />
        <StatCard label="Failed Payments" value={stats?.failedPayments ?? 0} hint="Declined or rejected" icon={XCircle} isLoading={isLoading} />
        <StatCard label="Offline Payments" value={stats?.offlinePayments ?? 0} hint="Cash & direct UPI" icon={Banknote} isLoading={isLoading} />
        <StatCard label="Refunds" value={stats ? `₹${stats.refunds.toFixed(2)}` : '—'} hint="Completed refunds" icon={RotateCcw} isLoading={isLoading} />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab('transactions')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
            activeTab === 'transactions' ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent' : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <CreditCard className="h-4 w-4" /> Transactions ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
            activeTab === 'invoices' ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent' : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <FileText className="h-4 w-4" /> Invoices ({invoices.length})
        </button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading payments and invoices..." />
      ) : error ? (
        <ErrorState title="Unable to load payments" message={error.message} onRetry={loadData} />
      ) : activeTab === 'transactions' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input placeholder="Search ref, customer, request..." leftIcon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
              <Select
                options={[
                  { value: '', label: 'All statuses' },
                  { value: 'paid', label: 'Paid' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'failed', label: 'Failed' },
                  { value: 'refunded', label: 'Refunded' },
                ]}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              />
              <Select
                options={[
                  { value: '', label: 'All methods' },
                  { value: 'online', label: 'Online (Razorpay)' },
                  { value: 'cash', label: 'Cash' },
                  { value: 'upi', label: 'Direct UPI' },
                ]}
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
              />
            </CardContent>
          </Card>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Reference</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPayments.length === 0 ? (
                <TableEmpty colSpan={7} message="No payment transactions match the current filter." />
              ) : (
                filteredPayments.map((pay) => (
                  <TableRow key={pay._id}>
                    <TableCell className="font-mono text-xs">{pay.transactionReference || '—'}</TableCell>
                    <TableCell>{pay.customerId?.name || '—'}</TableCell>
                    <TableCell className="font-mono text-xs text-ink-secondary">{pay.serviceRequestId?.requestNumber || '—'}</TableCell>
                    <TableCell className="uppercase text-xs text-ink-secondary">{pay.paymentMethod}</TableCell>
                    <TableCell className="tabular-nums font-medium">{pay.currency || 'INR'} {Number(pay.amount || 0).toFixed(2)}</TableCell>
                    <TableCell><Badge variant={PAYMENT_BADGE[pay.paymentStatus] || 'neutral'} dot>{pay.paymentStatus}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {pay.verificationStatus === 'awaiting_verification' && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => handleVerifyOffline(pay, 'verified')}>Verify</Button>
                            <Button size="sm" variant="ghost" onClick={() => handleVerifyOffline(pay, 'rejected')}>Reject</Button>
                          </>
                        )}
                        {pay.paymentStatus === 'paid' && pay.refundStatus !== 'completed' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRefundTarget(pay);
                              setRefundAmount(String(pay.amount));
                              setRefundReason('');
                            }}
                            title="Issue Refund"
                          >
                            <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Invoice #</TableHead>
              <TableHead>Request</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">PDF</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.length === 0 ? (
              <TableEmpty colSpan={7} message="No invoices generated yet. Invoices are automatically created when an admin approves a service report." />
            ) : (
              invoices.map((inv) => (
                <TableRow key={inv._id}>
                  <TableCell className="font-mono text-xs font-medium text-ink">{inv.invoiceNumber}</TableCell>
                  <TableCell className="font-mono text-xs text-ink-secondary">{inv.serviceRequestId?.requestNumber || '—'}</TableCell>
                  <TableCell>{inv.customerId?.name || '—'}</TableCell>
                  <TableCell className="tabular-nums font-medium">₹{Number(inv.totalAmount || 0).toFixed(2)}</TableCell>
                  <TableCell className="tabular-nums text-ink-secondary">₹{Number(inv.paidAmount || 0).toFixed(2)}</TableCell>
                  <TableCell><Badge variant={PAYMENT_BADGE[inv.paymentStatus] || 'neutral'} dot>{inv.paymentStatus}</Badge></TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleDownloadInvoicePdf(inv)} title="Download PDF Invoice">
                      <Download className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      {/* Record Offline Payment Modal */}
      <Modal isOpen={offlineOpen} onClose={() => setOfflineOpen(false)} title="Record Offline Payment (Cash / Direct UPI)" description="Select a pending approved invoice to record a verified cash or direct UPI payment.">
        <form onSubmit={handleRecordOffline} className="space-y-4">
          <Select
            label="Pending Invoice"
            required
            placeholder="Select invoice"
            options={pendingInvoices.map((inv) => ({
              value: inv._id,
              label: `${inv.invoiceNumber} · ${inv.customerId?.name || 'Customer'} (Due: ₹${(inv.totalAmount - inv.paidAmount).toFixed(2)})`,
            }))}
            value={offlineForm.invoiceId}
            onChange={(e) => {
              const inv = pendingInvoices.find((i) => i._id === e.target.value);
              const due = inv ? (inv.totalAmount - inv.paidAmount).toFixed(2) : '';
              setOfflineForm((p) => ({ ...p, invoiceId: e.target.value, amount: due }));
            }}
          />
          {selectedInvoice && (
            <p className="text-xs text-ink-secondary">
              Outstanding Balance: <span className="font-semibold text-ink">₹{selectedBalance.toFixed(2)}</span>
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Received Amount (INR)" type="number" min="0.01" step="0.01" required value={offlineForm.amount} onChange={(e) => setOfflineForm((p) => ({ ...p, amount: e.target.value }))} />
            <Select
              label="Method"
              options={[
                { value: 'cash', label: 'Cash' },
                { value: 'upi', label: 'Direct UPI' },
              ]}
              value={offlineForm.paymentMethod}
              onChange={(e) => setOfflineForm((p) => ({ ...p, paymentMethod: e.target.value }))}
            />
          </div>
          <Input label="UPI / Receipt Reference (Optional)" value={offlineForm.transactionReference} onChange={(e) => setOfflineForm((p) => ({ ...p, transactionReference: e.target.value }))} />
          <Textarea label="Notes" rows={2} value={offlineForm.notes} onChange={(e) => setOfflineForm((p) => ({ ...p, notes: e.target.value }))} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setOfflineOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={submitting}>Confirm &amp; Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Refund Modal */}
      <Modal isOpen={Boolean(refundTarget)} onClose={() => setRefundTarget(null)} title="Process Refund" description={refundTarget ? `Original payment: ${refundTarget.currency || 'INR'} ${refundTarget.amount}` : ''}>
        <form onSubmit={handleRefundSubmit} className="space-y-4">
          <Input label="Refund Amount (INR)" type="number" min="0.01" step="0.01" required value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
          <Textarea label="Refund Reason (Required)" required rows={3} value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={refunding}>Confirm Refund</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
