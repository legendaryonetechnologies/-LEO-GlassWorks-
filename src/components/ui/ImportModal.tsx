import { useState } from 'react';
import { Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button, Modal, Select } from './Primitives';
import { parseSpreadsheetFile } from '@/lib/exporters';

interface ImportField {
  key: string;
  label: string;
  required?: boolean;
}

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: ImportField[];
  onImportRows: (rows: Record<string, string>[]) => { imported: number; errors: string[] };
}

export function ImportModal({ open, onClose, title, fields, onImportRows }: ImportModalProps) {
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<{ imported: number; errors: string[] } | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    setSummary(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (!parsed.headers.length || !parsed.rows.length) {
        setError('No readable rows found in the selected file.');
        return;
      }
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      const autoMap: Record<string, string> = {};
      for (const f of fields) {
        const match = parsed.headers.find(
          (h) => h.toLowerCase().replace(/[^a-z0-9]/g, '') === f.key.toLowerCase().replace(/[^a-z0-9]/g, '') ||
                 h.toLowerCase().includes(f.label.toLowerCase().split(' ')[0])
        );
        if (match) autoMap[f.key] = match;
      }
      setMapping(autoMap);
    } catch (err) {
      setError(`Could not read file: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  };

  const handleApply = () => {
    setError('');
    const missingRequired = fields.filter((f) => f.required && !mapping[f.key]);
    if (missingRequired.length > 0) {
      setError(`Map required field(s): ${missingRequired.map((f) => f.label).join(', ')}`);
      return;
    }
    const mapped = rows.map((row) => {
      const out: Record<string, string> = {};
      for (const f of fields) {
        out[f.key] = mapping[f.key] ? (row[mapping[f.key]] ?? '') : '';
      }
      return out;
    });
    const res = onImportRows(mapped);
    setSummary(res);
  };

  const handleClose = () => {
    setHeaders([]);
    setRows([]);
    setMapping({});
    setError('');
    setSummary(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title={title} subtitle="Upload CSV or Excel (.xlsx) with column mapping and row-level validation." maxWidth="max-w-2xl">
      <div className="space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-charcoal-300 dark:border-charcoal-700 rounded-lg p-6 cursor-pointer hover:border-ice-500 hover:bg-ice-50/50 dark:hover:bg-charcoal-800/40 transition-colors">
          <Upload className="w-6 h-6 text-ice-600 dark:text-ice-400 mb-2" />
          <span className="text-xs font-medium text-charcoal-700 dark:text-charcoal-200">
            Click to select a CSV or Excel (.xlsx) file
          </span>
          <span className="text-[11px] text-charcoal-500 mt-1">
            {rows.length > 0 ? `${rows.length} rows detected (${headers.length} columns)` : 'All rows are validated before saving'}
          </span>
          <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFile} />
        </label>

        {error && (
          <div className="flex items-start gap-2 p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {headers.length > 0 && !summary && (
          <div className="space-y-3">
            <div className="text-xs font-semibold text-charcoal-800 dark:text-charcoal-200">Column Mapping</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fields.map((f) => (
                <div key={f.key}>
                  <label className="block text-[11px] font-medium text-charcoal-600 dark:text-charcoal-400 mb-1">
                    {f.label} {f.required && <span className="text-rose-500">*</span>}
                  </label>
                  <Select
                    value={mapping[f.key] || ''}
                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}
                  >
                    <option value="">— Ignore —</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </Select>
                </div>
              ))}
            </div>

            <div className="border border-charcoal-200 dark:border-charcoal-700 rounded-md overflow-x-auto max-h-40">
              <table className="w-full text-[11px]">
                <thead className="bg-charcoal-50 dark:bg-charcoal-800 text-charcoal-600 dark:text-charcoal-300">
                  <tr>
                    {fields.filter((f) => mapping[f.key]).map((f) => (
                      <th key={f.key} className="px-2 py-1.5 text-left font-medium">{f.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal-100 dark:divide-charcoal-800">
                  {rows.slice(0, 4).map((r, i) => (
                    <tr key={i}>
                      {fields.filter((f) => mapping[f.key]).map((f) => (
                        <td key={f.key} className="px-2 py-1 text-charcoal-700 dark:text-charcoal-300 whitespace-nowrap">
                          {r[mapping[f.key]] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={handleClose}>Cancel</Button>
              <Button variant="primary" onClick={handleApply}>Validate & Import {rows.length} Rows</Button>
            </div>
          </div>
        )}

        {summary && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Imported {summary.imported} valid record(s).</div>
                {summary.errors.length > 0 && (
                  <div className="mt-1 text-amber-700 dark:text-amber-300">{summary.errors.length} row(s) skipped due to validation errors.</div>
                )}
              </div>
            </div>
            {summary.errors.length > 0 && (
              <div className="max-h-36 overflow-y-auto rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 p-2.5 text-[11px] text-rose-700 dark:text-rose-300 space-y-1">
                {summary.errors.map((e, i) => <div key={i}>{e}</div>)}
              </div>
            )}
            <div className="flex justify-end">
              <Button variant="primary" onClick={handleClose}>Done</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

