import { jsPDF } from 'jspdf';
import { Product } from '../types';
import { calculateCompleteSet } from './setCalculator';
import { formatDateTR } from './stockSession';

export type StockReportViewMode = 'PRODUCT_SUMMARY' | 'PACKAGE_DETAIL';

export interface CompleteProductRow {
  productId: string;
  productName: string;
  category: string;
  totalKoliCount: number;
  completeSets: number;
  totalPhysicalBoxes: number;
}

export interface IncompleteProductRow {
  productId: string;
  productName: string;
  category: string;
  totalKoliCount: number;
  completeSets: number;
  maxPackageQty: number;
  totalPhysicalBoxes: number;
  missingSummary: string;
}

export interface CompletePackageRow {
  productId: string;
  koliId: string;
  productName: string;
  category: string;
  koliOrder: string;
  koliName: string;
  barcode: string;
  quantity: number;
}

export interface IncompletePackageRow {
  productId: string;
  koliId: string;
  productName: string;
  category: string;
  koliOrder: string;
  koliName: string;
  barcode: string;
  quantity: number;
  targetQty: number;
  missingCount: number;
}

export interface StockStatusReportStats {
  completeProductCount: number;
  totalCompleteSets: number;
  incompleteProductCount: number;
  totalPhysicalBoxes: number;
  completePhysicalBoxes: number;
  incompletePhysicalBoxes: number;
}

export interface StockStatusReportData {
  generatedAt: string;
  categoryFilter: string;
  searchTerm: string;
  completeProducts: CompleteProductRow[];
  incompleteProducts: IncompleteProductRow[];
  completePackages: CompletePackageRow[];
  incompletePackages: IncompletePackageRow[];
  stats: StockStatusReportStats;
}

export function buildStockStatusReport(
  products: Product[],
  categoryFilter: string = 'ALL',
  searchTerm: string = ''
): StockStatusReportData {
  const q = searchTerm.trim().toLowerCase();
  const completeProducts: CompleteProductRow[] = [];
  const incompleteProducts: IncompleteProductRow[] = [];
  const completePackages: CompletePackageRow[] = [];
  const incompletePackages: IncompletePackageRow[] = [];

  let totalCompleteSets = 0;
  let completePhysicalBoxes = 0;
  let incompletePhysicalBoxes = 0;

  const sortedProducts = [...products].sort((a, b) =>
    a.name.localeCompare(b.name, 'tr')
  );

  for (const prod of sortedProducts) {
    if (categoryFilter !== 'ALL' && prod.category !== categoryFilter) continue;

    if (q) {
      const prodHit =
        prod.name.toLowerCase().includes(q) ||
        (prod.category || '').toLowerCase().includes(q);
      const pkgHit = prod.packages.some(
        (pkg) =>
          pkg.name.toLowerCase().includes(q) ||
          (pkg.barcode || '').toLowerCase().includes(q)
      );
      if (!prodHit && !pkgHit) continue;
    }

    const sortedPkgs = [...prod.packages].sort((a, b) => a.koliIndex - b.koliIndex);
    if (sortedPkgs.length === 0) continue;

    const status = calculateCompleteSet(prod);
    if (status.maxPackageQty <= 0) continue;

    const totalPhysical = sortedPkgs.reduce(
      (sum, pkg) => sum + Math.max(0, pkg.quantity),
      0
    );

    const isComplete =
      status.completeSets > 0 && status.missingPackagesToReachMax.length === 0;

    if (isComplete) {
      totalCompleteSets += status.completeSets;
      completePhysicalBoxes += totalPhysical;

      completeProducts.push({
        productId: prod.id,
        productName: prod.name,
        category: prod.category || '-',
        totalKoliCount: sortedPkgs.length,
        completeSets: status.completeSets,
        totalPhysicalBoxes: totalPhysical,
      });

      for (const pkg of sortedPkgs) {
        completePackages.push({
          productId: prod.id,
          koliId: pkg.koliId,
          productName: prod.name,
          category: prod.category || '-',
          koliOrder: `${pkg.koliIndex}/${sortedPkgs.length}`,
          koliName: pkg.name,
          barcode: pkg.barcode || '',
          quantity: Math.max(0, pkg.quantity),
        });
      }
    } else {
      incompletePhysicalBoxes += totalPhysical;

      const missingSummary = status.missingPackagesToReachMax
        .map((m) => `Koli ${m.koliIndex} · ${m.koliName} (${m.missingCount} eksik)`)
        .join(', ');

      incompleteProducts.push({
        productId: prod.id,
        productName: prod.name,
        category: prod.category || '-',
        totalKoliCount: sortedPkgs.length,
        completeSets: status.completeSets,
        maxPackageQty: status.maxPackageQty,
        totalPhysicalBoxes: totalPhysical,
        missingSummary: missingSummary || '-',
      });

      for (const pkg of sortedPkgs) {
        const qty = Math.max(0, pkg.quantity);
        incompletePackages.push({
          productId: prod.id,
          koliId: pkg.koliId,
          productName: prod.name,
          category: prod.category || '-',
          koliOrder: `${pkg.koliIndex}/${sortedPkgs.length}`,
          koliName: pkg.name,
          barcode: pkg.barcode || '',
          quantity: qty,
          targetQty: status.maxPackageQty,
          missingCount: Math.max(0, status.maxPackageQty - qty),
        });
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    categoryFilter,
    searchTerm: searchTerm.trim(),
    completeProducts,
    incompleteProducts,
    completePackages,
    incompletePackages,
    stats: {
      completeProductCount: completeProducts.length,
      totalCompleteSets,
      incompleteProductCount: incompleteProducts.length,
      totalPhysicalBoxes: completePhysicalBoxes + incompletePhysicalBoxes,
      completePhysicalBoxes,
      incompletePhysicalBoxes,
    },
  };
}

interface PdfCol {
  header: string;
  width: number;
  align: 'left' | 'right' | 'center';
}

interface PdfRow {
  cells: string[];
  accentCol?: number;
  accentColor?: string;
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const safe = String(text ?? '');
  if (ctx.measureText(safe).width <= maxWidth) return safe;
  let clipped = safe;
  while (clipped.length > 1 && ctx.measureText(clipped + '…').width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return clipped + '…';
}

export function exportStockStatusReportToPDF(
  report: StockStatusReportData,
  viewMode: StockReportViewMode,
  orientation: 'landscape' | 'portrait' = 'landscape'
): void {
  const isProductView = viewMode === 'PRODUCT_SUMMARY';
  const isPortrait = orientation === 'portrait';

  const completeCols: PdfCol[] = isProductView
    ? [
        { header: 'Ürün Adı', width: 0.5, align: 'left' },
        { header: 'Koli Çeşidi', width: 0.16, align: 'center' },
        { header: 'Tam Takım', width: 0.17, align: 'right' },
        { header: 'Toplam Koli', width: 0.17, align: 'right' },
      ]
    : [
        { header: 'Ürün Adı', width: 0.36, align: 'left' },
        { header: 'Koli', width: 0.3, align: 'left' },
        { header: 'Barkod', width: 0.2, align: 'left' },
        { header: 'Adet', width: 0.14, align: 'right' },
      ];

  const incompleteCols: PdfCol[] = isProductView
    ? [
        { header: 'Ürün Adı', width: 0.3, align: 'left' },
        { header: 'Tam Takım', width: 0.12, align: 'right' },
        { header: 'Hedef', width: 0.1, align: 'right' },
        { header: 'Eksik Koli Detayı', width: 0.48, align: 'left' },
      ]
    : [
        { header: 'Ürün Adı', width: 0.25, align: 'left' },
        { header: 'Koli', width: 0.23, align: 'left' },
        { header: 'Barkod', width: 0.17, align: 'left' },
        { header: 'Mevcut', width: 0.11, align: 'right' },
        { header: 'Hedef', width: 0.11, align: 'right' },
        { header: 'Eksik', width: 0.13, align: 'right' },
      ];

  const completeRows: PdfRow[] = isProductView
    ? report.completeProducts.map((r) => ({
        cells: [
          r.productName,
          `${r.totalKoliCount} koli`,
          String(r.completeSets),
          String(r.totalPhysicalBoxes),
        ],
        accentCol: 2,
        accentColor: '#047857',
      }))
    : report.completePackages.map((r) => ({
        cells: [
          r.productName,
          `${r.koliOrder} · ${r.koliName}`,
          r.barcode || '-',
          String(r.quantity),
        ],
        accentCol: 3,
        accentColor: '#047857',
      }));

  const incompleteRows: PdfRow[] = isProductView
    ? report.incompleteProducts.map((r) => ({
        cells: [
          r.productName,
          String(r.completeSets),
          String(r.maxPackageQty),
          r.missingSummary,
        ],
        accentCol: 3,
        accentColor: '#B45309',
      }))
    : report.incompletePackages.map((r) => ({
        cells: [
          r.productName,
          `${r.koliOrder} · ${r.koliName}`,
          r.barcode || '-',
          String(r.quantity),
          String(r.targetQty),
          r.missingCount > 0 ? `−${r.missingCount}` : 'Tam',
        ],
        accentCol: 5,
        accentColor: r.missingCount > 0 ? '#C2410C' : '#047857',
      }));

  const PAGE_W = isPortrait ? 1170 : 1654;
  const PAGE_H = isPortrait ? 1654 : 1170;
  const MM_W = isPortrait ? 210 : 297;
  const MM_H = isPortrait ? 297 : 210;
  const MARGIN_X = isPortrait ? 44 : 58;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_LIMIT = PAGE_H - 64;
  const SECTION_BANNER_H = isPortrait ? 38 : 40;
  const TABLE_HEADER_H = isPortrait ? 34 : 36;
  const ROW_H = isPortrait ? 34 : 35;
  const EMPTY_H = 48;
  const FONT_FAMILY =
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const MONO_FAMILY =
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const formattedDate = formatDateTR(report.generatedAt);
  const filterMeta = [
    isProductView ? 'Ürün Bazlı' : 'Koli Bazlı',
    report.searchTerm ? `Arama: "${report.searchTerm}"` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const pageSnapshots: string[] = [];
  let cursorY = 0;
  let isFirstPage = true;

  const startPage = (first: boolean) => {
    isFirstPage = first;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Top dark-slate bar
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, PAGE_W, 8);

    if (first) {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${isPortrait ? 26 : 30}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Stok Durum Raporu', MARGIN_X, 32);

      ctx.fillStyle = '#475569';
      ctx.font = `400 ${isPortrait ? 13 : 15}px ${FONT_FAMILY}`;
      ctx.fillText(
        truncateText(
          ctx,
          'Kolileri tam ürünler üstte, eksik kolisi olan ürünler en altta ayrı listelenir.',
          CONTENT_W - (isPortrait ? 230 : 300)
        ),
        MARGIN_X,
        68
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = `600 ${isPortrait ? 14 : 15}px ${FONT_FAMILY}`;
      ctx.fillText(`Tarih: ${formattedDate}`, PAGE_W - MARGIN_X, 34);
      ctx.fillStyle = '#64748B';
      ctx.font = `400 ${isPortrait ? 13 : 14}px ${FONT_FAMILY}`;
      ctx.fillText(filterMeta, PAGE_W - MARGIN_X, 58);

      // Thin single-line inline summary strip (1 row in landscape, compact 2x2 in portrait)
      const summary = [
        {
          label: 'Tam Takım Ürün',
          value: String(report.stats.completeProductCount),
          color: '#047857',
        },
        {
          label: 'Toplam Tam Takım',
          value: String(report.stats.totalCompleteSets),
          color: '#0F172A',
        },
        {
          label: 'Eksik Kolili Ürün',
          value: String(report.stats.incompleteProductCount),
          color: report.stats.incompleteProductCount > 0 ? '#C2410C' : '#0F172A',
        },
        {
          label: 'Toplam Fiziki Koli',
          value: String(report.stats.totalPhysicalBoxes),
          color: '#0F172A',
        },
      ];

      const stripY = 104;
      const stripRows = isPortrait ? 2 : 1;
      const stripH = stripRows === 2 ? 68 : 42;
      const perRow = stripRows === 2 ? 2 : 4;
      const cellW = CONTENT_W / perRow;
      const rowH = stripH / stripRows;

      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.fillRect(MARGIN_X, stripY, CONTENT_W, stripH);
      ctx.strokeRect(MARGIN_X, stripY, CONTENT_W, stripH);

      if (stripRows === 2) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(MARGIN_X, stripY + rowH);
        ctx.lineTo(MARGIN_X + CONTENT_W, stripY + rowH);
        ctx.stroke();
      }

      summary.forEach((item, idx) => {
        const rIdx = Math.floor(idx / perRow);
        const cIdx = idx % perRow;
        const cx = MARGIN_X + cIdx * cellW;
        const cy = stripY + rIdx * rowH;

        if (cIdx > 0) {
          ctx.strokeStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(cx, cy + 7);
          ctx.lineTo(cx, cy + rowH - 7);
          ctx.stroke();
        }

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#475569';
        ctx.font = `500 ${isPortrait ? 12 : 13}px ${FONT_FAMILY}`;
        ctx.fillText(truncateText(ctx, item.label, cellW * 0.68), cx + 14, cy + rowH / 2);

        ctx.textAlign = 'right';
        ctx.fillStyle = item.color;
        ctx.font = `700 ${isPortrait ? 15 : 16}px ${MONO_FAMILY}`;
        ctx.fillText(item.value, cx + cellW - 14, cy + rowH / 2);
      });

      cursorY = stripY + stripH + 20;
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${isPortrait ? 20 : 22}px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Stok Durum Raporu (Devam)', MARGIN_X, 32);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748B';
      ctx.font = `400 ${isPortrait ? 13 : 14}px ${FONT_FAMILY}`;
      ctx.fillText(`${formattedDate} · ${filterMeta}`, PAGE_W - MARGIN_X, 36);

      cursorY = 78;
    }
  };

  const flushPage = () => {
    pageSnapshots.push(canvas.toDataURL('image/jpeg', 0.92));
  };

  const drawSectionBanner = (
    title: string,
    subtitle: string,
    accentHex: string,
    bgHex: string,
    borderHex: string,
    textHex: string
  ) => {
    ctx.fillStyle = bgHex;
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 1.5;
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, SECTION_BANNER_H);
    ctx.strokeRect(MARGIN_X, cursorY, CONTENT_W, SECTION_BANNER_H);

    // Top thin stripe instead of thick left bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, 4);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = textHex;
    ctx.font = `700 18px ${FONT_FAMILY}`;
    ctx.fillText(title, MARGIN_X + 16, cursorY + SECTION_BANNER_H / 2 + 1);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = `500 14px ${FONT_FAMILY}`;
    ctx.fillText(subtitle, PAGE_W - MARGIN_X - 16, cursorY + SECTION_BANNER_H / 2 + 1);

    cursorY += SECTION_BANNER_H;
  };

  const drawTableHeader = (cols: PdfCol[]) => {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, TABLE_HEADER_H);

    ctx.font = `600 14px ${FONT_FAMILY}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';

    let x = MARGIN_X;
    cols.forEach((col) => {
      const colW = col.width * CONTENT_W;
      const pad = 12;
      ctx.textAlign = col.align;
      const tx =
        col.align === 'left'
          ? x + pad
          : col.align === 'right'
          ? x + colW - pad
          : x + colW / 2;
      ctx.fillText(
        truncateText(ctx, col.header, colW - pad * 2),
        tx,
        cursorY + TABLE_HEADER_H / 2
      );
      x += colW;
    });

    cursorY += TABLE_HEADER_H;
  };

  const drawSection = (
    title: string,
    subtitle: string,
    emptyText: string,
    cols: PdfCol[],
    rows: PdfRow[],
    accentHex: string,
    bgHex: string,
    borderHex: string,
    textHex: string,
    continuationLabel: string
  ) => {
    const minNeeded =
      SECTION_BANNER_H + TABLE_HEADER_H + (rows.length > 0 ? ROW_H : EMPTY_H);
    if (cursorY + minNeeded > BOTTOM_LIMIT && !isFirstPage) {
      flushPage();
      startPage(false);
    } else if (cursorY + minNeeded > BOTTOM_LIMIT && isFirstPage) {
      flushPage();
      startPage(false);
    }

    drawSectionBanner(title, subtitle, accentHex, bgHex, borderHex, textHex);
    drawTableHeader(cols);

    if (rows.length === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, EMPTY_H);
      ctx.strokeRect(MARGIN_X, cursorY, CONTENT_W, EMPTY_H);

      ctx.fillStyle = '#64748B';
      ctx.font = `500 15px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emptyText, PAGE_W / 2, cursorY + EMPTY_H / 2);
      cursorY += EMPTY_H;
      return;
    }

    let stripeIdx = 0;
    for (let i = 0; i < rows.length; i++) {
      if (cursorY + ROW_H > BOTTOM_LIMIT) {
        flushPage();
        startPage(false);
        drawSectionBanner(
          `${title} (${continuationLabel})`,
          subtitle,
          accentHex,
          bgHex,
          borderHex,
          textHex
        );
        drawTableHeader(cols);
        stripeIdx = 0;
      }

      const row = rows[i];
      ctx.fillStyle = stripeIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      ctx.fillRect(MARGIN_X, cursorY, CONTENT_W, ROW_H);

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, cursorY + ROW_H);
      ctx.lineTo(MARGIN_X + CONTENT_W, cursorY + ROW_H);
      ctx.stroke();

      // Subtle outer side borders for crisp table geometry
      ctx.strokeStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, cursorY);
      ctx.lineTo(MARGIN_X, cursorY + ROW_H);
      ctx.moveTo(MARGIN_X + CONTENT_W, cursorY);
      ctx.lineTo(MARGIN_X + CONTENT_W, cursorY + ROW_H);
      ctx.stroke();

      let cellX = MARGIN_X;
      cols.forEach((col, cIdx) => {
        const colW = col.width * CONTENT_W;
        const pad = 12;
        const isNumeric = col.align === 'right' || col.header === 'Barkod';
        ctx.font = isNumeric
          ? `${cIdx === row.accentCol ? '700' : '500'} 14px ${MONO_FAMILY}`
          : `${cIdx === 0 || cIdx === row.accentCol ? '600' : '400'} 14px ${FONT_FAMILY}`;

        ctx.fillStyle =
          cIdx === row.accentCol && row.accentColor
            ? row.accentColor
            : cIdx === 0
            ? '#0F172A'
            : '#334155';

        ctx.textAlign = col.align;
        ctx.textBaseline = 'middle';
        const tx =
          col.align === 'left'
            ? cellX + pad
            : col.align === 'right'
            ? cellX + colW - pad
            : cellX + colW / 2;

        ctx.fillText(
          truncateText(ctx, row.cells[cIdx] ?? '', colW - pad * 2),
          tx,
          cursorY + ROW_H / 2
        );
        cellX += colW;
      });

      cursorY += ROW_H;
      stripeIdx += 1;
    }

    // Bottom border closing the table
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, cursorY);
    ctx.lineTo(MARGIN_X + CONTENT_W, cursorY);
    ctx.stroke();
  };

  startPage(true);

  drawSection(
    '1. Stokta Olan Ürünler (Kolileri Tam)',
    `${report.stats.completeProductCount} ürün · ${report.stats.totalCompleteSets} tam takım · ${report.stats.completePhysicalBoxes} koli`,
    'Seçili filtrede kolileri tam olan stoklu ürün bulunamadı.',
    completeCols,
    completeRows,
    '#059669',
    '#ECFDF5',
    '#A7F3D0',
    '#065F46',
    'Devam'
  );

  cursorY += 30;

  drawSection(
    '2. Eksik Kolisi Olan Ürünler',
    `${report.stats.incompleteProductCount} ürün · ${report.stats.incompletePhysicalBoxes} koli`,
    'Eksik kolisi olan ürün bulunmamaktadır.',
    incompleteCols,
    incompleteRows,
    '#D97706',
    '#FFFBEB',
    '#FCD34D',
    '#92400E',
    'Devam'
  );

  flushPage();

  const totalPages = pageSnapshots.length;
  const footerLineY = MM_H - 11.5;
  const footerTextY = MM_H - 6.8;
  const footerMarginX = isPortrait ? 8 : 11;

  pageSnapshots.forEach((dataUrl, idx) => {
    if (idx > 0) pdf.addPage('a4', orientation);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, MM_W, MM_H, undefined, 'FAST');

    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(footerMarginX, footerLineY, MM_W - footerMarginX, footerLineY);
    pdf.setFontSize(8.2);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Koli & Depo Takip Sistemi', footerMarginX, footerTextY);
    pdf.text(`Sayfa ${idx + 1} / ${totalPages}`, MM_W - footerMarginX, footerTextY, {
      align: 'right',
    });
  });

  const viewSlug = isProductView ? 'Urun' : 'Koli';
  const orientSlug = isPortrait ? 'Dikey' : 'Yatay';
  const dateSlug = report.generatedAt.slice(0, 10);
  pdf.save(`Stok_Durum_Raporu_${viewSlug}_${orientSlug}_${dateSlug}.pdf`);
}
