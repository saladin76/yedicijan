"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Loader2, Moon } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";

type Item = {
  id: string;
  title: string;
  sharePriceUSD: number | null;
  isActive: boolean;
  currentAmount: number;
};

type Region = {
  id: string;
  name: string;
  items: Item[];
};

type ApiShape = {
  settings: { id: string; isActive: boolean } | null;
  regions: Region[];
};

export default function RamadanPackagesPage() {
  const [data, setData] = useState<ApiShape | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingPage, setTogglingPage] = useState(false);
  // local text state for price inputs, keyed by campaign id, so typing doesn't fight the server value
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get<ApiShape>("/api/admin/ramadan-packages");
      setData(res.data);
      const drafts: Record<string, string> = {};
      for (const region of res.data.regions) {
        for (const item of region.items) {
          drafts[item.id] = item.sharePriceUSD != null ? String(item.sharePriceUSD) : "";
        }
      }
      setPriceDrafts(drafts);
    } catch {
      toast.error("تعذر تحميل بيانات باقات رمضان");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const togglePageActive = async (next: boolean) => {
    if (!data?.settings) return;
    setTogglingPage(true);
    try {
      await axios.patch(`/api/categories/${data.settings.id}`, { isActive: next });
      setData({ ...data, settings: { ...data.settings, isActive: next } });
      toast.success(next ? "صفحة باقات رمضان بقت ظاهرة للزوار" : "صفحة باقات رمضان بقت متوقفة عن الزوار");
    } catch {
      toast.error("تعذر تغيير حالة الصفحة");
    } finally {
      setTogglingPage(false);
    }
  };

  const saveItemActive = async (itemId: string, next: boolean) => {
    setSavingId(itemId);
    try {
      await axios.patch(`/api/admin/ramadan-packages/${itemId}`, { isActive: next });
      setData((prev) =>
        prev
          ? {
              ...prev,
              regions: prev.regions.map((r) => ({
                ...r,
                items: r.items.map((it) => (it.id === itemId ? { ...it, isActive: next } : it)),
              })),
            }
          : prev,
      );
    } catch {
      toast.error("تعذر تحديث حالة البند");
    } finally {
      setSavingId(null);
    }
  };

  const saveItemPrice = async (itemId: string) => {
    const raw = priceDrafts[itemId];
    const price = Number(raw);
    if (!raw || !Number.isFinite(price) || price < 0) {
      toast.error("أدخل سعرًا صحيحًا");
      return;
    }
    setSavingId(itemId);
    try {
      await axios.patch(`/api/admin/ramadan-packages/${itemId}`, { sharePriceUSD: price });
      setData((prev) =>
        prev
          ? {
              ...prev,
              regions: prev.regions.map((r) => ({
                ...r,
                items: r.items.map((it) => (it.id === itemId ? { ...it, sharePriceUSD: price } : it)),
              })),
            }
          : prev,
      );
      toast.success("اتحدّث السعر");
    } catch {
      toast.error("تعذر تحديث السعر");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader
        title="باقات رمضان"
        icon={Moon}
        description="إدارة أسعار بنود كل منطقة، وتفعيل/إيقاف صفحة باقات رمضان العامة على الموقع."
        actions={
          data?.settings ? (
            <div className="flex items-center gap-3 rounded-lg border bg-card px-4 py-2">
              <span className="text-sm font-medium">
                {data.settings.isActive ? "الصفحة ظاهرة للزوار" : "الصفحة متوقفة"}
              </span>
              <Switch
                checked={data.settings.isActive}
                disabled={togglingPage}
                onCheckedChange={togglePageActive}
              />
            </div>
          ) : null
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : !data?.settings ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            لسه ما اتعملش seed للبيانات. شغّل <code dir="ltr">npx tsx scripts/seed-ramadan-packages.ts</code> على السيرفر أولاً.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {data.regions.map((region) => (
            <Card key={region.id}>
              <CardContent className="p-5">
                <h3 className="mb-3 text-base font-bold">{region.name}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-right text-xs text-muted-foreground">
                        <th className="py-2 pe-3 font-medium">البند</th>
                        <th className="py-2 pe-3 font-medium">السعر (دولار)</th>
                        <th className="py-2 pe-3 font-medium">مُفعّل</th>
                        <th className="py-2 font-medium">مجموع التبرعات حتى الآن</th>
                      </tr>
                    </thead>
                    <tbody>
                      {region.items.map((item) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="py-2 pe-3">{item.title}</td>
                          <td className="py-2 pe-3">
                            <div className="flex items-center gap-2">
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                className="h-8 w-24"
                                dir="ltr"
                                value={priceDrafts[item.id] ?? ""}
                                onChange={(e) =>
                                  setPriceDrafts((d) => ({ ...d, [item.id]: e.target.value }))
                                }
                                onBlur={() => {
                                  const original = item.sharePriceUSD != null ? String(item.sharePriceUSD) : "";
                                  if (priceDrafts[item.id] !== original) saveItemPrice(item.id);
                                }}
                                disabled={savingId === item.id}
                              />
                              {savingId === item.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            </div>
                          </td>
                          <td className="py-2 pe-3">
                            <Switch
                              checked={item.isActive}
                              disabled={savingId === item.id}
                              onCheckedChange={(next) => saveItemActive(item.id, next)}
                            />
                          </td>
                          <td className="py-2 text-muted-foreground" dir="ltr">
                            ${item.currentAmount.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
