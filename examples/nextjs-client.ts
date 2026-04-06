export type PrintReceiptPayload = {
  title: string;
  subtitle?: string;
  meta?: string;
  items?: Array<{ name: string; subtitle?: string; qty?: string | number; total?: string }>;
  totals?: Array<{ label: string; value: string; strong?: boolean }>;
  footer?: string;
  printerName?: string;
};

const PRINT_AGENT_URL = process.env.NEXT_PUBLIC_PRINT_AGENT_URL || 'http://127.0.0.1:3920';

async function agentFetch(path: string, body: unknown) {
  const response = await fetch(`${PRINT_AGENT_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || 'Print request failed');
  return json;
}

export async function printReceipt(payload: PrintReceiptPayload) {
  return agentFetch('/print/receipt', payload);
}

export async function printInvoice(payload: unknown) {
  return agentFetch('/print/invoice', payload);
}

export async function printLabel(payload: unknown) {
  return agentFetch('/print/label', payload);
}

export async function printEscPosRaw(payload: { payload: string; printerName?: string }) {
  return agentFetch('/print/raw', { ...payload, encoding: 'base64' });
}

export async function printZpl(payload: { zpl: string; host?: string; printerName?: string }) {
  return agentFetch('/print/zpl', payload);
}
