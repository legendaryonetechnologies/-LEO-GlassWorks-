import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Send, ArrowRight, Bot, User } from 'lucide-react';
import { useAppStore, filterByBranch } from '@/store/useAppStore';
import { calculateWastePercent, formatArea } from '@/lib/calculations';
import { formatINR, todayISO } from '@/lib/utils';
import { Button, Card, Input, PageHeader } from '@/components/ui/Primitives';

interface AssistantReply {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  filtersApplied?: string;
  links?: { label: string; to: string }[];
  records?: { code: string; meta: string }[];
}

const SUGGESTED_QUESTIONS = [
  'Which orders are overdue right now?',
  'How much sheet stock and reserved area do we have?',
  'Show recorded waste and high-waste jobs',
  'Which sheets are held or quarantined?',
  'Summarize pending QA rework and holds',
  'What is our outstanding invoice balance and job margin?',
];

export function AssistantPage() {
  const navigate = useNavigate();
  const { activeBranchId, branches, sheets, orders, jobs, inspections, invoices, settings } = useAppStore();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantReply[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am the simulated local assistant for LEO GlassWorks. I run purely on deterministic TypeScript selectors over your stored browser records — no external AI API or cloud model is connected. Choose a prompt below or ask about stock, reserved area, overdue orders, waste, QA holds, or invoice balances.',
      filtersApplied: `Branch scope: ${activeBranchId === 'all' ? 'All branches' : branches.find((b) => b.id === activeBranchId)?.name}`,
    },
  ]);

  const answerQuery = (raw: string) => {
    const q = raw.trim().toLowerCase();
    if (!q) return;
    const today = todayISO();
    const sSheets = filterByBranch(sheets, activeBranchId).filter((s) => s.status !== 'archived');
    const sOrders = filterByBranch(orders, activeBranchId).filter((o) => o.status !== 'archived' && o.status !== 'cancelled');
    const sJobs = filterByBranch(jobs, activeBranchId).filter((j) => j.stage !== 'archived' && j.stage !== 'cancelled');
    const sQA = filterByBranch(inspections, activeBranchId).filter((i) => !i.archived);
    const sInv = filterByBranch(invoices, activeBranchId).filter((i) => !i.archived && i.status !== 'void');
    const branchLabel = activeBranchId === 'all' ? 'All Branches' : branches.find((b) => b.id === activeBranchId)?.name || activeBranchId;

    let reply: AssistantReply;

    if (q.includes('overdue') || q.includes('late') || q.includes('due')) {
      const overdue = sOrders.filter((o) => o.dueDate < today && o.status !== 'dispatched');
      const open = sOrders.filter((o) => o.status !== 'dispatched');
      reply = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: overdue.length > 0
          ? `Found ${overdue.length} overdue order(s) past due date (${today}) out of ${open.length} open orders in ${branchLabel}.`
          : `No overdue orders found in ${branchLabel}. There are ${open.length} open order(s) currently active.`,
        filtersApplied: `orders.dueDate < "${today}" AND status NOT IN (dispatched, cancelled, archived) | branch=${branchLabel}`,
        records: overdue.map((o) => ({ code: o.orderNumber, meta: `${o.customerName} · Due ${o.dueDate} · ${o.status}` })),
        links: [{ label: 'Open Orders & Quotes', to: '/orders' }],
      };
    } else if (q.includes('stock') || q.includes('sheet') || q.includes('reserv') || q.includes('offcut')) {
      if (q.includes('held') || q.includes('hold') || q.includes('quarantin')) {
        const held = sSheets.filter((s) => s.status === 'held');
        reply = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: held.length > 0
            ? `There are ${held.length} held/quarantined sheet(s) in ${branchLabel} requiring manual review before allocation.`
            : `No sheets are currently on hold in ${branchLabel}.`,
          filtersApplied: `sheets.status == "held" | branch=${branchLabel}`,
          records: held.map((s) => ({ code: s.sheetId, meta: `${s.sku} · ${s.condition} · ${s.location}` })),
          links: [{ label: 'Inspect Sheet Inventory', to: '/inventory' }],
        };
      } else {
        const avail = sSheets.reduce((sum, s) => sum + s.availableAreaSqft, 0);
        const res = sSheets.reduce((sum, s) => sum + s.reservedAreaSqft, 0);
        const offcuts = sSheets.filter((s) => s.condition === 'Offcut / Remnant' && s.status !== 'consumed');
        reply = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: `In ${branchLabel}: Available stock is ${formatArea(avail, settings.defaultAreaUnit)}, Reserved area is ${formatArea(res, settings.defaultAreaUnit)}, with ${offcuts.length} usable offcut sheet(s).`,
          filtersApplied: `sheets.status != "archived" | branch=${branchLabel}`,
          records: sSheets.filter((s) => s.availableAreaSqft > 0).slice(0, 5).map((s) => ({
            code: s.sheetId,
            meta: `${s.sku} · ${s.availableAreaSqft.toFixed(2)} sq.ft avail / ${s.reservedAreaSqft.toFixed(2)} res`,
          })),
          links: [{ label: 'Open Sheet Inventory', to: '/inventory' }],
        };
      }
    } else if (q.includes('waste') || q.includes('remnant') || q.includes('scrap') || q.includes('job')) {
      const used = sJobs.reduce((s, j) => s + j.usedAreaSqft, 0);
      const waste = sJobs.reduce((s, j) => s + j.wasteAreaSqft, 0);
      const pct = calculateWastePercent(used, waste);
      const highWaste = sJobs.filter((j) => calculateWastePercent(j.usedAreaSqft, j.wasteAreaSqft) > settings.wasteWarningPercent);
      reply = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: `Across ${sJobs.length} job(s) in ${branchLabel}, recorded waste is ${formatArea(waste, settings.defaultAreaUnit)} (${pct.toFixed(1)}% of ${used.toFixed(1)} used + ${waste.toFixed(1)} waste sq.ft). ${highWaste.length} job(s) exceed your ${settings.wasteWarningPercent}% threshold.`,
        filtersApplied: `jobs.stage NOT IN (archived, cancelled) | branch=${branchLabel}`,
        records: highWaste.map((j) => ({
          code: j.jobNumber,
          meta: `${calculateWastePercent(j.usedAreaSqft, j.wasteAreaSqft).toFixed(1)}% waste (${j.wasteAreaSqft} sq.ft) · ${j.orderNumber}`,
        })),
        links: [{ label: 'Open Production Jobs', to: '/production' }],
      };
    } else if (q.includes('qa') || q.includes('quality') || q.includes('rework') || q.includes('reject') || q.includes('hold')) {
      const flagged = sQA.filter((i) => ['pending', 'rework', 'hold', 'rejected'].includes(i.disposition));
      const accepted = sQA.reduce((s, i) => s + i.acceptedQty, 0);
      reply = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: `In ${branchLabel}, ${accepted} piece(s) are accepted across ${sQA.length} QA record(s), and ${flagged.length} record(s) are flagged for pending review, rework, hold, or rejection.`,
        filtersApplied: `inspections.disposition IN (pending, rework, hold, rejected) | branch=${branchLabel}`,
        records: flagged.map((i) => ({ code: i.inspectionNumber, meta: `${i.pieceId} · ${i.disposition} (${i.jobNumber})` })),
        links: [{ label: 'Open Quality & Packing', to: '/quality' }],
      };
    } else if (q.includes('invoice') || q.includes('balance') || q.includes('margin') || q.includes('profit') || q.includes('revenue') || q.includes('payment')) {
      const rev = sInv.reduce((s, i) => s + i.invoiceSubtotal, 0);
      const bal = sInv.reduce((s, i) => s + i.balanceAmount, 0);
      const margin = sInv.reduce((s, i) => s + i.estimatedMargin, 0);
      const dueInvoices = sInv.filter((i) => i.balanceAmount > 0);
      reply = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: `In ${branchLabel} across ${sInv.length} active demo invoice(s): Ex-tax revenue is ${formatINR(rev)}, estimated margin is ${formatINR(margin)} (${rev > 0 ? ((margin / rev) * 100).toFixed(1) : '0'}%), and outstanding balance is ${formatINR(bal)} across ${dueInvoices.length} invoice(s).`,
        filtersApplied: `invoices.status != "void" AND archived == false | branch=${branchLabel}`,
        records: dueInvoices.map((i) => ({ code: i.invoiceNumber, meta: `${i.customerName} · Due ${formatINR(i.balanceAmount, true)}` })),
        links: [{ label: 'Open Sales & Reports', to: '/reports' }],
      };
    } else {
      reply = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: 'I can only answer verified queries over stored LEO GlassWorks records (sheet stock, reserved area, held sheets, overdue orders, production waste, QA rework/holds, invoices, and job margins). I do not provide structural, cutting-plan, safety, legal, or external generative AI advice. Try one of the suggested questions below.',
        filtersApplied: 'No matching rule-based intent found — abstained without fabrication.',
      };
    }

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: raw },
      reply,
    ]);
    setInput('');
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <PageHeader
        title="Local Assistant"
        description="Simulated local assistant — no external AI. Answers use transparent rule-based selectors over your browser-stored records."
      />

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => answerQuery(q)}
            className="text-[11px] px-3 py-1.5 rounded-full bg-white dark:bg-charcoal-900 border border-ice-200 dark:border-charcoal-700 text-ice-700 dark:text-ice-300 hover:bg-ice-50 dark:hover:bg-charcoal-800 transition-colors cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      <Card className="flex flex-col h-[520px] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-charcoal-200 dark:border-charcoal-800 bg-charcoal-50 dark:bg-charcoal-800/50 flex items-center gap-2 text-xs text-charcoal-600 dark:text-charcoal-300">
          <Sparkles className="w-3.5 h-3.5 text-ice-600" />
          <span className="font-semibold">Simulated local assistant — no external AI</span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((m) => (
            <div key={m.id} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {m.role === 'assistant' && (
                <div className="w-7 h-7 rounded-full bg-ice-100 dark:bg-ice-900/50 text-ice-700 dark:text-ice-300 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[82%] rounded-lg p-3 text-xs space-y-2 ${
                  m.role === 'user'
                    ? 'bg-ice-600 text-white'
                    : 'bg-charcoal-50 dark:bg-charcoal-800/70 border border-charcoal-200/80 dark:border-charcoal-700 text-charcoal-800 dark:text-charcoal-100'
                }`}
              >
                <div className="leading-relaxed">{m.text}</div>
                {m.records && m.records.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {m.records.map((r, idx) => (
                      <div key={idx} className="px-2 py-1 rounded bg-white dark:bg-charcoal-900 border border-charcoal-200/70 dark:border-charcoal-700 flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-ice-700 dark:text-ice-300">{r.code}</span>
                        <span className="text-charcoal-500 truncate">{r.meta}</span>
                      </div>
                    ))}
                  </div>
                )}
                {m.filtersApplied && (
                  <div className="text-[10px] font-mono text-charcoal-400 pt-1 border-t border-charcoal-200/60 dark:border-charcoal-700/60">
                    Filter: {m.filtersApplied}
                  </div>
                )}
                {m.links && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {m.links.map((l) => (
                      <button
                        key={l.to}
                        onClick={() => navigate(l.to)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-ice-700 dark:text-ice-300 hover:underline cursor-pointer"
                      >
                        {l.label} <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-7 h-7 rounded-full bg-charcoal-800 text-white flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            answerQuery(input);
          }}
          className="p-3 border-t border-charcoal-200 dark:border-charcoal-800 flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about overdue orders, stock, waste, QA holds or margins..."
            className="text-xs"
          />
          <Button type="submit" variant="primary"><Send className="w-3.5 h-3.5" /> Ask</Button>
        </form>
      </Card>
    </div>
  );
}
