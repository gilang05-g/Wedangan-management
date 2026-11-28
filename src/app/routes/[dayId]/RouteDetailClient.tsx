'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, ArrowRight, FileText, Ban, AlertTriangle, RotateCcw } from 'lucide-react';
import { TopHeader } from '@/components/layout/TopHeader';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StallListItem } from '@/components/visits/StallListItem';
import { useWMSData } from '@/hooks/useWMSData';

interface RouteDetailClientProps {
  dayId: string;
}

export default function RouteDetailClient({ dayId }: RouteDetailClientProps) {
  const { routes, visits, getDayStats, markEntireRouteClosed, unmarkEntireRouteClosed } = useWMSData();

  const currentRoute = routes.find((r) => r.id === dayId);
  const stats = getDayStats(dayId);

  const [showCloseRouteModal, setShowCloseRouteModal] = useState(false);
  const [closeRouteReason, setCloseRouteReason] = useState('Libur Rutin / Hujan');

  if (!currentRoute && routes.length > 0) {
    return notFound();
  }

  const routeName = currentRoute?.name || 'Senin Malam';
  const totalStalls = currentRoute?.stalls.length || 25;
  const completedStalls = stats.completedStalls;

  const handleConfirmCloseRoute = () => {
    markEntireRouteClosed(dayId, closeRouteReason);
    setShowCloseRouteModal(false);
  };

  const handleRestoreRoute = () => {
    if (confirm('Buka kembali seluruh wedangan yang ditandai libur di rute ini?')) {
      unmarkEntireRouteClosed(dayId);
    }
  };

  return (
    <div className="flex flex-col min-h-full">
      <TopHeader
        title="Daftar Wedangan"
        subtitle={routeName}
        showBack={true}
        backHref="/routes"
      />

      <div className="p-4 space-y-4 flex-1">
        {/* Progress & Route Info Header */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">{routeName}</h2>
              <p className="text-[11px] font-semibold text-slate-400 tracking-wide uppercase">
                {currentRoute?.routeArea || 'WILAYAH DISTRIBUSI'}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-semibold text-slate-600 block">
                Progress:
              </span>
              <span className="text-xs font-bold text-emerald-600">
                {completedStalls} dari {totalStalls} wedangan
              </span>
            </div>
          </div>

          <ProgressBar current={completedStalls} total={totalStalls} />

          {/* Sub-status breakdown (Buka vs Tutup/Libur) */}
          <div className="flex items-center justify-between pt-0.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-emerald-700">
                {stats.activeStalls} Buka
              </span>
              {stats.closedStalls > 0 && (
                <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  {stats.closedStalls} Libur/Tutup
                </span>
              )}
            </div>

            {/* Tombol Liburkan Seluruh Rute */}
            {!stats.isRouteClosed ? (
              <button
                type="button"
                onClick={() => setShowCloseRouteModal(true)}
                className="text-[11px] font-semibold text-amber-600 hover:text-amber-800 flex items-center gap-1 hover:underline"
              >
                <Ban className="w-3 h-3" />
                <span>Liburkan Rute Ini</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRestoreRoute}
                className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Buka Kembali Rute</span>
              </button>
            )}
          </div>

          {/* Rekapitulasi Quick Link Banner */}
          {stats.isAllCompleted ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center justify-between text-xs text-emerald-800">
              <div className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {stats.isRouteClosed
                    ? 'Seluruh rute telah ditandai libur.'
                    : 'Semua wedangan selesai dicatat!'}
                </span>
              </div>
              <Link
                href={`/routes/${dayId}/rekap`}
                className="font-bold text-[#FF9012] hover:text-[#E67E08] flex items-center gap-1 shrink-0 ml-2"
              >
                <span>Lihat Rekap</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">
                {totalStalls - completedStalls} tempat belum dicatat
              </span>
              <Link
                href={`/routes/${dayId}/rekap`}
                className="text-[11px] font-bold text-slate-500 hover:text-orange-500 flex items-center gap-1"
              >
                <FileText className="w-3 h-3" />
                <span>Ringkasan Sementara</span>
              </Link>
            </div>
          )}
        </div>

        {/* CTA Selesaikan Rute when done */}
        {stats.isAllCompleted && (
          <Link
            href={`/routes/${dayId}/rekap`}
            className="w-full bg-[#FF9012] hover:bg-[#E67E08] text-white py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm shadow-orange-200 active:scale-[0.99] transition-all"
          >
            <span>Selesaikan Rute & Kirim WhatsApp</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}

        {/* List of 25 Stalls */}
        <div className="space-y-2">
          {currentRoute?.stalls.map((stall) => {
            const visitKey = `${dayId}_${stall.id}`;
            const visit = visits[visitKey];

            return (
              <StallListItem
                key={stall.id}
                stall={stall}
                dayId={dayId}
                visit={visit}
              />
            );
          })}
        </div>
      </div>

      {/* Modal Konfirmasi Liburkan Seluruh Rute */}
      {showCloseRouteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 space-y-4 shadow-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2.5 text-amber-600">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Liburkan Seluruh Rute?</h3>
                <p className="text-xs text-slate-500">{routeName}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Seluruh 25 wedangan pada rute ini akan ditandai sebagai <strong>Tutup / Libur</strong> dengan penjualan 0 pcs dan stok tersimpan tetap aman.
            </p>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">
                Keterangan / Alasan Libur:
              </label>
              <input
                type="text"
                value={closeRouteReason}
                onChange={(e) => setCloseRouteReason(e.target.value)}
                placeholder="Misal: Libur Rutin, Tanggal Merah, Hujan"
                className="w-full px-3 py-2 text-xs font-semibold text-slate-800 border border-slate-200 rounded-xl focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmCloseRoute}
                className="flex-1 bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-xl text-xs font-bold transition-colors"
              >
                Ya, Tandai Rute Libur
              </button>
              <button
                type="button"
                onClick={() => setShowCloseRouteModal(false)}
                className="px-4 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
