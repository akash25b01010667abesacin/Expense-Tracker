import JSZip from 'jszip';
import { ProjectFileItem } from '../types/finance';

export function formatInr(amount: number, showDecimals = false): string {
  const absVal = Math.abs(amount);
  const formatted = absVal.toLocaleString('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadRepositoryZip(files: ProjectFileItem[]) {
  const zip = new JSZip();
  const root = zip.folder('Personal-Expense-Tracker');
  if (!root) return;

  for (const file of files) {
    root.file(file.path, file.content);
  }
  root.file('screenshots/.gitkeep', '# Place Power BI Desktop & Oracle SQL Developer screenshots here\n');

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Personal-Expense-Tracker.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const MONTH_OPTIONS = [
  { value: 'ALL' as const, label: 'All 12 Months (2026)' },
  { value: 1, label: 'January 2026' },
  { value: 2, label: 'February 2026' },
  { value: 3, label: 'March 2026' },
  { value: 4, label: 'April 2026' },
  { value: 5, label: 'May 2026' },
  { value: 6, label: 'June 2026' },
  { value: 7, label: 'July 2026' },
  { value: 8, label: 'August 2026' },
  { value: 9, label: 'September 2026' },
  { value: 10, label: 'October 2026' },
  { value: 11, label: 'November 2026' },
  { value: 12, label: 'December 2026' },
];
