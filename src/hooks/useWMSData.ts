'use client';

import { useState, useCallback, useMemo, useSyncExternalStore } from 'react';
import { RouteDay, VisitRecord, AppSettings, ExpenseItem } from '@/types';
import { DEFAULT_SETTINGS } from '@/constants';
import { DUMMY_ROUTES } from '@/data/dummy-routes';
import {
  getStoredRoutes,
  getStoredVisits,
  getAppSettings,
  getStoredExpenses,
  saveStoredVisits,
  saveAppSettings,
  saveStoredExpenses,
  saveStoredRoutes,
  resetAllData,
  exportAllDataAsJSON,
  importDataFromJSON,
  getPreviousVisitStock,
  checkAndPurgeExpiredData,
} from '@/lib/storage';
import {
  getAutoRouteIdForNow,
  getFormattedCurrentDate,
  getCurrentDayName,
  getCurrentTimeOfDay,
} from '@/lib/dates';

const subscribe = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};

  // Periksa dan bersihkan data sementara jika sudah lewat jam 12 malam
  checkAndPurgeExpiredData();

  const handleMidnightCheck = () => {
    checkAndPurgeExpiredData();
    callback();
  };

  window.addEventListener('storage', callback);
  window.addEventListener('wms-data-changed', callback);
  window.addEventListener('focus', handleMidnightCheck);
  document.addEventListener('visibilitychange', handleMidnightCheck);

  // Jadwalkan timer tepat saat jam 12 malam (00:00:01)
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  const msUntilMidnight = Math.max(1000, midnight.getTime() - now.getTime());
  const midnightTimer = setTimeout(handleMidnightCheck, msUntilMidnight);

  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('wms-data-changed', callback);
    window.removeEventListener('focus', handleMidnightCheck);
    document.removeEventListener('visibilitychange', handleMidnightCheck);
    clearTimeout(midnightTimer);
  };
};

const emptySubscribe = () => () => {};

export const useWMSData = () => {
  // Safe hydration check via useSyncExternalStore
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // Dynamic Today Info
  const todayFormattedDate = useSyncExternalStore(
    emptySubscribe,
    () => getFormattedCurrentDate(),
    () => getFormattedCurrentDate()
  );

  const todayDayName = useSyncExternalStore(
    emptySubscribe,
    () => getCurrentDayName(),
    () => getCurrentDayName()
  );

  const todayTimeOfDay = useSyncExternalStore(
    emptySubscribe,
    () => getCurrentTimeOfDay(),
    () => getCurrentTimeOfDay()
  );

  // Sync with localStorage reactively
  const routesJson = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(getStoredRoutes()),
    () => JSON.stringify(DUMMY_ROUTES)
  );

  const visitsJson = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(getStoredVisits()),
    () => JSON.stringify({})
  );

  const settingsJson = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(getAppSettings()),
    () => JSON.stringify(DEFAULT_SETTINGS)
  );

  const expensesJson = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(getStoredExpenses()),
    () => JSON.stringify({})
  );

  const routes: RouteDay[] = useMemo(() => {
    try {
      return JSON.parse(routesJson);
    } catch {
      return DUMMY_ROUTES;
    }
  }, [routesJson]);

  const visits: Record<string, VisitRecord> = useMemo(() => {
    try {
      return JSON.parse(visitsJson);
    } catch {
      return {};
    }
  }, [visitsJson]);

  const settings: AppSettings = useMemo(() => {
    try {
      return JSON.parse(settingsJson);
    } catch {
      return DEFAULT_SETTINGS;
    }
  }, [settingsJson]);

  const expenses: Record<string, ExpenseItem[]> = useMemo(() => {
    try {
      return JSON.parse(expensesJson);
    } catch {
      return {};
    }
  }, [expensesJson]);

  // Session route selection (defaults to today's auto-detected route)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  // Auto-detected route matching today's actual day and hour
  const todayRouteId = useMemo(() => {
    return getAutoRouteIdForNow(routes);
  }, [routes]);

  const todayRoute = useMemo(() => {
    return routes.find((r) => r.id === todayRouteId) || routes[0] || DUMMY_ROUTES[0];
  }, [routes, todayRouteId]);

  // Active route: selected route on dashboard or today's auto-detected route
  const activeRoute = useMemo(() => {
    const targetId = selectedRouteId || todayRouteId;
    return routes.find((r) => r.id === targetId) || todayRoute;
  }, [routes, selectedRouteId, todayRouteId, todayRoute]);

  const setActiveRouteId = useCallback((routeId: string) => {
    setSelectedRouteId(routeId);
  }, []);

  const resetToTodayRoute = useCallback(() => {
    setSelectedRouteId(null);
  }, []);

  // Save single visit
  const recordVisit = useCallback((record: VisitRecord) => {
    const visitKey = `${record.dayId}_${record.stallId}`;
    const current = getStoredVisits();
    const updated = {
      ...current,
      [visitKey]: record,
    };
    saveStoredVisits(updated);
  }, []);

  // Mark single stall as closed/libur
  const markStallClosed = useCallback(
    (dayId: string, stallId: string, reason = 'Tutup / Libur', stockAwalFallback = 20) => {
      const visitKey = `${dayId}_${stallId}`;
      const current = getStoredVisits();
      const existing = current[visitKey];

      const initialStock = existing?.stockAwal ?? stockAwalFallback;
      const record: VisitRecord = {
        dayId,
        stallId,
        stockAwal: initialStock,
        stockSisa: initialStock,
        qtyTerjual: 0,
        stockBaru: 0,
        stockAkhir: initialStock,
        unitPrice: settings.defaultPrice,
        isCompleted: true,
        isClosed: true,
        closedReason: reason,
        updatedAt: new Date().toISOString(),
      };

      const updated = {
        ...current,
        [visitKey]: record,
      };
      saveStoredVisits(updated);
    },
    [settings.defaultPrice]
  );

  // Mark entire route as closed/libur
  const markEntireRouteClosed = useCallback(
    (dayId: string, reason = 'Seluruh Rute Libur') => {
      const targetRoute = routes.find((r) => r.id === dayId);
      if (!targetRoute) return;

      const current = getStoredVisits();
      const updated = { ...current };

      targetRoute.stalls.forEach((stall) => {
        const visitKey = `${dayId}_${stall.id}`;
        const existing = current[visitKey];
        const initialStock = existing?.stockAwal ?? stall.initialStockDefault ?? 20;

        updated[visitKey] = {
          dayId,
          stallId: stall.id,
          stockAwal: initialStock,
          stockSisa: initialStock,
          qtyTerjual: 0,
          stockBaru: 0,
          stockAkhir: initialStock,
          unitPrice: settings.defaultPrice,
          isCompleted: true,
          isClosed: true,
          closedReason: reason,
          updatedAt: new Date().toISOString(),
        };
      });

      saveStoredVisits(updated);
    },
    [routes, settings.defaultPrice]
  );

  // Unmark entire route closed (restore)
  const unmarkEntireRouteClosed = useCallback(
    (dayId: string) => {
      const targetRoute = routes.find((r) => r.id === dayId);
      if (!targetRoute) return;

      const current = getStoredVisits();
      const updated = { ...current };

      targetRoute.stalls.forEach((stall) => {
        const visitKey = `${dayId}_${stall.id}`;
        if (updated[visitKey]?.isClosed) {
          delete updated[visitKey];
        }
      });

      saveStoredVisits(updated);
    },
    [routes]
  );

  // Save expenses for a route
  const saveExpenses = useCallback((dayId: string, dayExpenses: ExpenseItem[]) => {
    const current = getStoredExpenses();
    const updated = {
      ...current,
      [dayId]: dayExpenses,
    };
    saveStoredExpenses(updated);
  }, []);

  // Update app settings
  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    const current = getAppSettings();
    const updated = { ...current, ...newSettings };
    saveAppSettings(updated);
  }, []);

  // Update stall details in route (for settings page)
  const updateRouteStalls = useCallback((updatedRoutes: RouteDay[]) => {
    saveStoredRoutes(updatedRoutes);
  }, []);

  // Reset all data
  const handleReset = useCallback(() => {
    resetAllData();
    setSelectedRouteId(null);
  }, []);

  // Calculate stats for a given day
  const getDayStats = useCallback(
    (dayId: string) => {
      const dayRoute = routes.find((r) => r.id === dayId);
      if (!dayRoute) {
        return {
          totalStalls: 0,
          completedStalls: 0,
          closedStalls: 0,
          activeStalls: 0,
          totalStockAwal: 0,
          totalStockSisa: 0,
          totalQtyTerjual: 0,
          totalStockBaru: 0,
          totalStockAkhir: 0,
          totalGrossSales: 0,
          totalExpenses: 0,
          totalNetSetor: 0,
          isAllCompleted: false,
          isRouteClosed: false,
          progressPercent: 0,
        };
      }

      const totalStalls = dayRoute.stalls.length;
      let completedStalls = 0;
      let closedStalls = 0;
      let activeStalls = 0;
      let totalStockAwal = 0;
      let totalStockSisa = 0;
      let totalQtyTerjual = 0;
      let totalStockBaru = 0;
      let totalStockAkhir = 0;
      let totalGrossSales = 0;

      dayRoute.stalls.forEach((stall) => {
        const key = `${dayId}_${stall.id}`;
        const record = visits[key];
        if (record && record.isCompleted) {
          completedStalls += 1;
          if (record.isClosed) {
            closedStalls += 1;
          } else {
            activeStalls += 1;
            totalStockAwal += record.stockAwal || 0;
            totalStockSisa += record.stockSisa || 0;
            totalQtyTerjual += record.qtyTerjual || 0;
            totalStockBaru += record.stockBaru || 0;
            totalStockAkhir += record.stockAkhir || 0;
            totalGrossSales += (record.qtyTerjual || 0) * (record.unitPrice || settings.defaultPrice);
          }
        }
      });

      const dayExpenses = expenses[dayId] || [];
      const totalExpenses = dayExpenses.reduce((sum, item) => sum + (item.amount || 0), 0);
      const totalNetSetor = totalGrossSales - totalExpenses;

      const progressPercent = totalStalls > 0 ? Math.round((completedStalls / totalStalls) * 100) : 0;
      const isAllCompleted = totalStalls > 0 && completedStalls === totalStalls;
      const isRouteClosed = totalStalls > 0 && closedStalls === totalStalls;

      return {
        totalStalls,
        completedStalls,
        closedStalls,
        activeStalls,
        totalStockAwal,
        totalStockSisa,
        totalQtyTerjual,
        totalStockBaru,
        totalStockAkhir,
        totalGrossSales,
        totalExpenses,
        totalNetSetor,
        isAllCompleted,
        isRouteClosed,
        progressPercent,
      };
    },
    [routes, visits, expenses, settings.defaultPrice]
  );

  return {
    isHydrated: isClient,
    routes,
    visits,
    settings,
    expenses,
    todayRoute,
    activeRoute,
    todayFormattedDate,
    todayDayName,
    todayTimeOfDay,
    setActiveRouteId,
    resetToTodayRoute,
    recordVisit,
    markStallClosed,
    markEntireRouteClosed,
    unmarkEntireRouteClosed,
    saveExpenses,
    updateSettings,
    updateRouteStalls,
    handleReset,
    getDayStats,
    exportAllDataAsJSON,
    importDataFromJSON,
    getPreviousVisitStock,
  };
};
