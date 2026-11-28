import { RouteDay, VisitRecord, ExpenseItem } from '@/types';
import { formatNumber, formatRupiah } from './calculations';

export interface WhatsAppReportPayload {
  route: RouteDay;
  visits: Record<string, VisitRecord>;
  expenses: ExpenseItem[];
  reportDate?: string;
}

export const generateWhatsAppMessage = ({
  route,
  visits,
  expenses,
  reportDate = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date()),
}: WhatsAppReportPayload): string => {
  const lines: string[] = [];

  // Hitung jumlah buka vs libur
  let totalLaku = 0;
  let totalGross = 0;
  let lastPrice = 1500;
  let activeStallsCount = 0;
  let closedStallsCount = 0;

  route.stalls.forEach((stall) => {
    const key = `${route.id}_${stall.id}`;
    const visit = visits[key];
    if (visit && visit.isCompleted) {
      if (visit.isClosed) {
        closedStallsCount += 1;
      } else {
        activeStallsCount += 1;
        totalLaku += visit.qtyTerjual;
        totalGross += visit.qtyTerjual * visit.unitPrice;
        lastPrice = visit.unitPrice;
      }
    }
  });

  const isEntireRouteClosed = route.stalls.length > 0 && closedStallsCount === route.stalls.length;

  lines.push('LAPORAN DISTRIBUSI');
  if (isEntireRouteClosed) {
    lines.push(`${route.name.toUpperCase()} (LIBUR / TUTUP)`);
  } else {
    lines.push(route.name.toUpperCase());
  }
  lines.push(`Tanggal: ${reportDate}`);
  lines.push('');
  lines.push('RUTE:');
  lines.push(route.routeArea.toUpperCase());
  lines.push('');

  if (isEntireRouteClosed) {
    lines.push('STATUS: SELURUH RUTE HARI INI DILIBURKAN / TUTUP');
    lines.push('');
  }

  // Stalls breakdown
  route.stalls.forEach((stall, index) => {
    const key = `${route.id}_${stall.id}`;
    const visit = visits[key];

    if (visit && visit.isCompleted) {
      if (visit.isClosed) {
        lines.push(`${index + 1}. ${stall.name.toUpperCase()}`);
        lines.push(`   STATUS: TUTUP / LIBUR (${visit.closedReason || 'Libur'})`);
        lines.push(`   Stok Tersimpan di Toko: ${visit.stockAkhir} pcs`);
        lines.push('');
      } else {
        lines.push(`${index + 1}. ${stall.name.toUpperCase()}`);
        lines.push(`   Stock Awal: ${visit.stockAwal}`);
        lines.push(`   Laku: ${visit.qtyTerjual}`);
        lines.push(`   Stock Sisa: ${visit.stockSisa}`);
        lines.push(`   Kirim Baru: ${visit.stockBaru}`);
        lines.push(`   Stock Akhir: ${visit.stockAkhir}`);
        lines.push('');
      }
    } else {
      lines.push(`${index + 1}. ${stall.name.toUpperCase()} (Belum Dicatat)`);
      lines.push('');
    }
  });

  // Total sales
  lines.push('TOTAL:');
  if (closedStallsCount > 0) {
    lines.push(`Keterangan: ${activeStallsCount} Buka, ${closedStallsCount} Tutup/Libur`);
  }
  lines.push(`Total Laku: ${formatNumber(totalLaku)} pcs`);
  lines.push(`Harga: ${formatRupiah(lastPrice)}`);
  lines.push(`Total Penjualan: ${formatRupiah(totalGross)}`);
  lines.push('');

  // Expenses breakdown
  const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
  lines.push('PENGELUARAN:');
  if (expenses.length === 0) {
    lines.push('- Tidak ada pengeluaran');
  } else {
    expenses.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.title}: ${formatRupiah(item.amount)}`);
    });
  }
  lines.push('');
  lines.push(`Total Pengeluaran: ${formatRupiah(totalExpenses)}`);
  lines.push('');

  // Total setor
  const totalSetor = totalGross - totalExpenses;
  lines.push('TOTAL SETOR:');
  lines.push(`${formatRupiah(totalGross)} - ${formatRupiah(totalExpenses)} = ${formatRupiah(totalSetor)}`);

  return lines.join('\n');
};

export const getWhatsAppUrl = (message: string): string => {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
};
