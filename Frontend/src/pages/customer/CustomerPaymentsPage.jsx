import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CreditCard, Download, FileText, Info, RefreshCw } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '../../components/ui';
import { apiClient } from '../../lib/api';
import { cn } from '../../lib/utils';

const PAYMENT_BADGE = {
  paid: 'success',
  pending: 'warning',
  partial: 'warning',
  processing: 'info',
  failed: 'danger',
  refunded: 'neutral',
};

export function CustomerPaymentsPage() {
  const [activeTab, setActiveTab] = useState('invoices');
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [upiTarget, setUpiTarget] = useState(null);
  const [upiRef, setUpiRef] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNotes, setUpiNotes] = useState('');
  const [submittingUpi, setSubmittingUpi] = useState(false);

  const handleSubmitUpiClaim = async (e) => {
    e.preventDefault();
    if (!upiTarget) return;
    setSubmittingUpi(true);
    setNotice(null);
    try {
      const res = await apiClient.post('/payments/offline-claim', {
        invoiceId: upiTarget._id,
        amount: Number(upiAmount),
        transactionReference: upiRef.trim(),
        notes: upiNotes.trim(),
      });
      setNotice({ type: 'success', message: res?.data?.message || 'UPI reference submitted for admin verification.' });
      setUpiTarget(null);
      setUpiRef('');
      setUpiAmount('');
      setUpiNotes('');
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: err?.message || 'Unable to submit UPI payment reference.' });
    } finally {
      setSubmittingUpi(false);
    }
  };

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [invRes, payRes] = await Promise.all([
        apiClient.get('/payments/invoices'),
        apiClient.get('/payments/my-payments'),
      ]);
      setInvoices(Array.isArray(invRes?.data?.data) ? invRes.data.data : []);
      setPayments(Array.isArray(payRes?.data?.data) ? payRes.data.data : []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadPdf = async (inv) => {
    setNotice(null);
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
      setNotice({ type: 'error', message: err?.message || 'Unable to download PDF invoice.' });
    }
  };

  const handlePayNow = async (inv) => {
    setNotice(null);
    setPayingId(inv._id);
    try {
      const orderRes = await apiClient.post('/payments/create-order', { invoiceId: inv._id });
      const orderData = orderRes?.data?.data;
      if (!window.Razorpay) {
        setNotice({
          type: 'error',
          message: 'Razorpay Checkout script is not loaded. Pay offline via Cash/UPI and request admin confirmation.',
        });
        return;
      }
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'ProofLoop',
        description: `Invoice ${orderData.invoiceNumber}`,
        order_id: orderData.orderId,
        handler: async (resp) => {
          try {
            await apiClient.post('/payments/verify', {
              invoiceId: inv._id,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setNotice({ type: 'success', message: 'Payment verified and invoice marked as PAID.' });
            await loadData();
          } catch (verifyErr) {
            setNotice({ type: 'error', message: verifyErr?.message || 'Payment verification failed.' });
          }
        },
      });
      rzp.open();
    } catch (err) {
      setNotice({
        type: 'error',
        message: err?.message || 'Online payment unavailable. Use Cash or Direct UPI with admin verification.',
      });
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div className="page-container space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Payments &amp; Invoices</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            View approved service invoices, pay securely online or via offline Cash/UPI, and download PDF invoices.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
          Refresh
        </Button>
      </div>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-control border px-4 py-3 text-sm ${
            notice.type === 'error'
              ? 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
              : 'border-primary/25 bg-primary-soft text-ink'
          }`}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{notice.message}</span>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-control border border-line bg-surface p-3 text-xs text-ink-secondary">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-primary dark:text-primary-accent" />
        <span>
          Invoices are generated only after administrator report approval. Online payments use Razorpay Checkout when configured; offline Cash/UPI payments are verified by administration.
        </span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-line">
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
            activeTab === 'invoices' ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent' : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <FileText className="h-4 w-4" /> My Invoices ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={cn(
            'inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium',
            activeTab === 'payments' ? 'border-primary text-primary dark:border-primary-accent dark:text-primary-accent' : 'border-transparent text-ink-secondary hover:text-ink'
          )}
        >
          <CreditCard className="h-4 w-4" /> Payment History ({payments.length})
        </button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading invoices and payments..." />
      ) : error ? (
        <ErrorState title="Unable to load billing" message={error.message} onRetry={loadData} />
      ) : activeTab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No invoices issued yet"
            description="Invoices are automatically generated once a manager approves your completed service report."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Invoice #</TableHead>
                <TableHead>Service Request</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => {
                const due = Math.max(0, Number(inv.totalAmount || 0) - Number(inv.paidAmount || 0));
                return (
                  <TableRow key={inv._id}>
                    <TableCell className="font-mono text-xs font-medium text-ink">{inv.invoiceNumber}</TableCell>
                    <TableCell>
                      <div className="text-sm text-ink">{inv.serviceRequestId?.serviceTitle || 'Service'}</div>
                      <div className="font-mono text-[11px] text-ink-secondary">{inv.serviceRequestId?.requestNumber}</div>
                    </TableCell>
                    <TableCell className="tabular-nums font-medium">₹{Number(inv.totalAmount || 0).toFixed(2)}</TableCell>
                    <TableCell className="tabular-nums text-ink-secondary">₹{due.toFixed(2)}</TableCell>
                    <TableCell><Badge variant={PAYMENT_BADGE[inv.paymentStatus] || 'neutral'} dot>{inv.paymentStatus}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {due > 0 && inv.paymentStatus !== 'paid' && (
                          <>
                            <Button size="sm" isLoading={payingId === inv._id} onClick={() => handlePayNow(inv)}>
                              Pay Now
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setUpiTarget(inv);
                                setUpiAmount(due.toFixed(2));
                                setUpiRef('');
                                setUpiNotes('');
                              }}
                            >
                              Submit UPI Ref
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => handleDownloadPdf(inv)} title="Download PDF Invoice">
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )
      ) : payments.length === 0 ? (
        <EmptyState icon={CreditCard} title="No payment records yet" description="Completed online and offline payments will appear here." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Reference</TableHead>
              <TableHead>Invoice</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((pay) => (
              <TableRow key={pay._id}>
                <TableCell className="font-mono text-xs">{pay.transactionReference || '—'}</TableCell>
                <TableCell className="font-mono text-xs text-ink-secondary">{pay.invoiceId?.invoiceNumber || '—'}</TableCell>
                <TableCell className="uppercase text-xs text-ink-secondary">{pay.paymentMethod}</TableCell>
                <TableCell className="tabular-nums font-medium">{pay.currency || 'INR'} {Number(pay.amount || 0).toFixed(2)}</TableCell>
                <TableCell className="text-xs text-ink-secondary">{new Date(pay.paidAt || pay.createdAt).toLocaleDateString()}</TableCell>
                <TableCell><Badge variant={PAYMENT_BADGE[pay.paymentStatus] || 'neutral'} dot>{pay.paymentStatus}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {/* Offline UPI Payment Claim Modal */}
      <Modal
        isOpen={Boolean(upiTarget)}
        onClose={() => setUpiTarget(null)}
        title={upiTarget ? `Submit Offline UPI Reference — ${upiTarget.invoiceNumber}` : 'Submit UPI Reference'}
        description="Payment remains Awaiting Verification until an administrator confirms receipt. Offline payments are never automatically marked paid."
      >
        <form onSubmit={handleSubmitUpiClaim} className="space-y-4">
          <Input
            label="Amount Paid (INR)"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={upiAmount}
            onChange={(e) => setUpiAmount(e.target.value)}
          />
          <Input
            label="UPI Transaction Reference / UTR"
            required
            placeholder="e.g., 432198765432"
            value={upiRef}
            onChange={(e) => setUpiRef(e.target.value)}
          />
          <Textarea
            label="Notes (Optional)"
            rows={2}
            value={upiNotes}
            onChange={(e) => setUpiNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-line">
            <Button type="button" variant="ghost" onClick={() => setUpiTarget(null)}>Cancel</Button>
            <Button type="submit" isLoading={submittingUpi}>Submit for Verification</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
