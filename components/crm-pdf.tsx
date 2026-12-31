// Modern PDF export for CRM invoices/quotes/contracts.
import { Document, Page, Text, View, Image, StyleSheet, Font, pdf } from "@react-pdf/renderer";

let fontsRegistered = false;
function ensureFonts() {
  if (fontsRegistered) return;
  Font.register({
    family: "Vazirmatn",
    fonts: [
      { src: "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/ttf/Vazirmatn-Regular.ttf", fontWeight: "normal" },
      { src: "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/ttf/Vazirmatn-Bold.ttf", fontWeight: "bold" },
    ],
  });
  fontsRegistered = true;
}

function fmtMoney(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

const styles = StyleSheet.create({
  page: { fontFamily: "Vazirmatn", fontSize: 10.5, padding: 36, color: "#0f172a", backgroundColor: "#ffffff", direction: "rtl" },
  pageLtr: { fontFamily: "Helvetica", fontSize: 10.5, padding: 36, color: "#0f172a", backgroundColor: "#ffffff" },
  accentBar: { height: 4, backgroundColor: "#ea580c", borderRadius: 2, marginBottom: 20 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16, paddingBottom: 14, borderBottomWidth: 1, borderColor: "#e2e8f0" },
  logo: { height: 34, maxWidth: 130, objectFit: "contain", marginBottom: 6 },
  title: { fontSize: 17, fontWeight: "bold", color: "#0f172a", marginBottom: 3 },
  number: { fontSize: 11, color: "#ea580c", fontWeight: "bold" },
  muted: { fontSize: 9, color: "#475569", lineHeight: 1.5 },
  metaBox: { backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 6, padding: 10, marginBottom: 16 },
  metaLabel: { fontSize: 8.5, color: "#64748b", marginBottom: 2 },
  metaValue: { fontSize: 11, fontWeight: "bold", color: "#0f172a" },
  table: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 6, overflow: "hidden", marginTop: 6 },
  trHead: { flexDirection: "row", backgroundColor: "#f1f5f9", borderBottomWidth: 1, borderColor: "#cbd5e1", paddingVertical: 7, paddingHorizontal: 8, fontWeight: "bold", fontSize: 9.5, color: "#334155" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#f1f5f9", paddingVertical: 7, paddingHorizontal: 8, fontSize: 10, color: "#0f172a" },
  cellDesc: { flex: 3.2 },
  cellNum: { flex: 1, textAlign: "right" },
  totalsWrap: { marginTop: 16, alignItems: "flex-end" },
  totalsBox: { width: 220, backgroundColor: "#f8fafc", borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 6, padding: 10 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4, fontSize: 10, color: "#334155" },
  grandRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderColor: "#cbd5e1", fontSize: 12.5, fontWeight: "bold", color: "#0f172a" },
  grandValue: { color: "#ea580c" },
  footer: { marginTop: 22, paddingTop: 10, borderTopWidth: 1, borderColor: "#e2e8f0", fontSize: 8.5, color: "#64748b", lineHeight: 1.5 },
  contractBody: { fontSize: 11, lineHeight: 1.8, marginTop: 12, color: "#1e293b" },
});

interface InvoiceItemRow { description: string; quantity: number; unitPrice: number; }
export interface InvoicePdfData {
  invoiceNumber: string; issueDate: string; contactName: string; heading?: string; footer?: string;
  items: InvoiceItemRow[]; subtotal: number; taxTotal: number; discount: number; total: number; currency: string;
  logoUrl?: string | null; dueDateStr?: string | null; dueLabel?: string; isQuote?: boolean;
}

export interface InvoicePdfLabels {
  invoiceTitle: string; billTo: string; description: string; qty: string; unit: string;
  subtotal: string; tax: string; discount: string; grandTotal: string; total?: string;
}

function InvoicePdfDocument({ data, labels, isRtl, dateStr }: { data: InvoicePdfData; labels: InvoicePdfLabels; isRtl: boolean; dateStr: string }) {
  ensureFonts();
  return (
    <Document>
      <Page size="A4" style={isRtl ? styles.page : styles.pageLtr}>
        <View style={styles.accentBar} />
        <View style={styles.headerRow}>
          <View>
            {data.logoUrl && <Image src={data.logoUrl} style={styles.logo} />}
            <Text style={styles.title}>{labels.invoiceTitle}</Text>
            <Text style={styles.number}>{data.invoiceNumber}</Text>
          </View>
          <View style={{ alignItems: isRtl ? "flex-start" : "flex-end" }}>
            <Text style={styles.muted}>{dateStr}</Text>
            {data.dueDateStr && <Text style={styles.muted}>{data.dueLabel ? `${data.dueLabel} ` : ""}{data.dueDateStr}</Text>}
          </View>
        </View>
        {data.heading && (
          <View style={styles.metaBox}>
            <Text style={styles.muted}>{data.heading}</Text>
          </View>
        )}
        <View style={styles.metaBox}>
          <Text style={styles.metaLabel}>{labels.billTo}</Text>
          <Text style={styles.metaValue}>{data.contactName}</Text>
        </View>
        <View style={styles.table}>
          <View style={styles.trHead}>
            <Text style={styles.cellDesc}>{labels.description}</Text>
            <Text style={styles.cellNum}>{labels.qty}</Text>
            <Text style={styles.cellNum}>{labels.unit}</Text>
            <Text style={styles.cellNum}>{labels.total || labels.grandTotal}</Text>
          </View>
          {data.items.map((it, i) => (
            <View key={i} style={styles.tr}>
              <Text style={styles.cellDesc}>{it.description}</Text>
              <Text style={styles.cellNum}>{it.quantity}</Text>
              <Text style={styles.cellNum}>{fmtMoney(it.unitPrice)}</Text>
              <Text style={styles.cellNum}>{fmtMoney(it.quantity * it.unitPrice)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.totalsWrap}>
          <View style={styles.totalsBox}>
            <View style={styles.totalRow}><Text>{labels.subtotal}</Text><Text>{fmtMoney(data.subtotal)}</Text></View>
            <View style={styles.totalRow}><Text>{labels.tax}</Text><Text>{fmtMoney(data.taxTotal)}</Text></View>
            {data.discount > 0 && <View style={styles.totalRow}><Text>{labels.discount}</Text><Text>-{fmtMoney(data.discount)}</Text></View>}
            <View style={styles.grandRow}>
              <Text>{labels.grandTotal}</Text>
              <Text style={styles.grandValue}>{fmtMoney(data.total)} {data.currency}</Text>
            </View>
          </View>
        </View>
        {data.footer && <Text style={styles.footer}>{data.footer}</Text>}
      </Page>
    </Document>
  );
}

export interface ContractPdfData {
  title: string; contactName: string; content: string; logoUrl?: string | null;
}
export interface ContractPdfLabels { contact: string }

function ContractPdfDocument({ data, labels, isRtl }: { data: ContractPdfData; labels: ContractPdfLabels; isRtl: boolean }) {
  ensureFonts();
  return (
    <Document>
      <Page size="A4" style={isRtl ? styles.page : styles.pageLtr}>
        <View style={styles.accentBar} />
        {data.logoUrl && <Image src={data.logoUrl} style={styles.logo} />}
        <Text style={styles.title}>{data.title}</Text>
        <Text style={styles.muted}>{labels.contact} {data.contactName}</Text>
        <Text style={styles.contractBody}>{data.content}</Text>
      </Page>
    </Document>
  );
}

async function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadInvoicePdf(data: InvoicePdfData, labels: InvoicePdfLabels, isRtl: boolean, dateStr: string) {
  const blob = await pdf(<InvoicePdfDocument data={data} labels={labels} isRtl={isRtl} dateStr={dateStr} />).toBlob();
  await downloadBlob(blob, `${data.isQuote ? "quote" : "invoice"}-${data.invoiceNumber}.pdf`);
}

export async function downloadContractPdf(data: ContractPdfData, labels: ContractPdfLabels, isRtl: boolean) {
  const blob = await pdf(<ContractPdfDocument data={data} labels={labels} isRtl={isRtl} />).toBlob();
  await downloadBlob(blob, `contract-${data.title.replace(/[^\w-]+/g, "_")}.pdf`);
}
