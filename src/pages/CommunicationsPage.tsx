import { useMemo, useState } from 'react';
import { MessageSquare, Copy, CheckCircle2, Plus, Send } from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { formatDateTime } from '@/lib/utils';
import { toast } from '@/store/useToastStore';
import type { CommunicationLog } from '@/types/domain';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '@/components/ui/Primitives';

export function CommunicationsPage() {
  const { activeBranchId, branches, customers, communications, settings, addCommunication, updateCommunicationStatus } = useAppStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [channel, setChannel] = useState<CommunicationLog['channel']>('whatsapp_demo');
  const [eventType, setEventType] = useState<CommunicationLog['eventType']>('dispatch_ready');
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [referenceCode, setReferenceCode] = useState('ORD-2601');
  const [messageBody, setMessageBody] = useState('');

  const scoped = useMemo(() => filterByBranch(communications, activeBranchId), [communications, activeBranchId]);

  const openDraftModal = () => {
    const cust = customers[0];
    const template = settings.notificationTemplates[eventType] || '';
    const filled = template
      .replace('{{customer}}', cust?.name || 'Customer')
      .replace('{{reference}}', referenceCode)
      .replace('{{company}}', settings.companyName)
      .replace('{{branch}}', branches[0]?.name || 'Yard')
      .replace('{{area}}', '46.52')
      .replace('{{amount}}', '₹8,014')
      .replace('{{stage}}', 'Ready Dispatch');
    setMessageBody(filled);
    setCreateOpen(true);
  };

  const applyTemplate = (nextEvent: CommunicationLog['eventType'], nextCustId: string, nextRef: string) => {
    const cust = customers.find((c) => c.id === nextCustId);
    const tpl = settings.notificationTemplates[nextEvent] || '';
    setMessageBody(
      tpl
        .replace('{{customer}}', cust?.name || 'Customer')
        .replace('{{reference}}', nextRef || 'REF')
        .replace('{{company}}', settings.companyName)
        .replace('{{branch}}', branches.find((b) => b.id === cust?.branchId)?.name || 'Yard')
        .replace('{{area}}', '—')
        .replace('{{amount}}', '—')
        .replace('{{stage}}', 'In Progress')
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === customerId);
    addCommunication({
      branchId: cust?.branchId || (activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'br-chn'),
      channel,
      recipientAlias: cust ? `${cust.name} (${cust.aliasPhone})` : 'Fictional Alias',
      eventType,
      referenceCode: referenceCode.trim() || 'LOCAL',
      messageBody: messageBody.trim(),
      status: 'draft',
    });
    toast.success('Draft saved locally', 'No external message was sent.');
    setCreateOpen(false);
  };

  const copyMessage = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast.success('Copied to clipboard'),
      () => toast.info('Copy not available in this browser')
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Local Communications (Demo)"
        description="WhatsApp notification demo drafts and local reminders. No external API, phone credentials or real message delivery."
        actions={<Button variant="primary" onClick={openDraftModal}><Plus className="w-3.5 h-3.5" /> New Draft Preview</Button>}
      />

      <Card className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200">
        <strong>Simulated Notification Workspace:</strong> Messages created here stay strictly in local browser storage. Marking a draft as "Simulated Sent" updates only the local demo record — nothing is transmitted to WhatsApp or any external server.
      </Card>

      {scoped.length === 0 ? (
        <Card><EmptyState icon={MessageSquare} title="No communication drafts yet" description="Create a WhatsApp notification demo draft or local reminder." /></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scoped.map((com) => (
            <Card key={com.id} className="p-4 flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-ice-700 dark:text-ice-300">
                    {com.channel === 'whatsapp_demo' ? 'WhatsApp Notification Demo' : 'Local Reminder'}
                  </div>
                  <div className="text-sm font-semibold text-charcoal-900 dark:text-white mt-0.5">{com.recipientAlias}</div>
                  <div className="text-[11px] text-charcoal-500">Ref: <span className="font-mono">{com.referenceCode}</span> · {formatDateTime(com.createdAt)}</div>
                </div>
                <StatusBadge status={com.status} />
              </div>

              <div className="p-3 rounded-lg bg-charcoal-50 dark:bg-charcoal-800/60 border border-charcoal-200/80 dark:border-charcoal-700 text-xs text-charcoal-700 dark:text-charcoal-200 leading-relaxed whitespace-pre-wrap">
                {com.messageBody}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <Button variant="ghost" size="xs" onClick={() => copyMessage(com.messageBody)}>
                  <Copy className="w-3.5 h-3.5" /> Copy
                </Button>
                {com.status === 'draft' && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      updateCommunicationStatus(com.id, 'simulated_sent');
                      toast.info('Marked Simulated Sent', 'Updated in local record only.');
                    }}
                  >
                    <Send className="w-3 h-3" /> Mark Simulated Sent
                  </Button>
                )}
                {com.status === 'simulated_sent' && (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      updateCommunicationStatus(com.id, 'acknowledged');
                      toast.success('Marked Acknowledged');
                    }}
                  >
                    <CheckCircle2 className="w-3 h-3" /> Acknowledge
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Notification Draft (Demo)" subtitle="Preview and edit message text locally using fictional recipient aliases." maxWidth="max-w-lg">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Channel</Label>
              <Select value={channel} onChange={(e) => setChannel(e.target.value as CommunicationLog['channel'])}>
                <option value="whatsapp_demo">WhatsApp Notification Demo</option>
                <option value="local_reminder">Local Reminder</option>
              </Select>
            </div>
            <div>
              <Label>Event Template</Label>
              <Select
                value={eventType}
                onChange={(e) => {
                  const next = e.target.value as CommunicationLog['eventType'];
                  setEventType(next);
                  applyTemplate(next, customerId, referenceCode);
                }}
              >
                <option value="quote_ready">Quote Ready</option>
                <option value="stock_reserved">Stock Reserved</option>
                <option value="job_update">Job Stage Update</option>
                <option value="qa_release">QA Release</option>
                <option value="dispatch_ready">Dispatch Ready</option>
                <option value="invoice_due">Invoice Balance Due</option>
              </Select>
            </div>
            <div>
              <Label>Recipient Alias</Label>
              <Select
                value={customerId}
                onChange={(e) => {
                  setCustomerId(e.target.value);
                  applyTemplate(eventType, e.target.value, referenceCode);
                }}
              >
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Reference Code</Label>
              <Input
                value={referenceCode}
                onChange={(e) => {
                  setReferenceCode(e.target.value);
                  applyTemplate(eventType, customerId, e.target.value);
                }}
              />
            </div>
          </div>
          <div>
            <Label required>Message Preview (Editable)</Label>
            <Textarea rows={4} value={messageBody} onChange={(e) => setMessageBody(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Local Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
