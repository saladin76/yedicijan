"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dt } from "@/lib/dashboard/i18n";
import {
  EXTRA_PIXEL_NAME_MAX_LENGTH,
  EXTRA_PIXEL_PLATFORMS,
  EXTRA_PIXEL_PLATFORM_LABELS,
  type ExtraPixelPlatform,
} from "@/lib/tracking/extra-pixel-rules";

type PixelRow = {
  id: string;
  platform: string;
  name: string;
  pixelId: string;
  enabled: boolean;
  updatedAt: string;
};

const PIXEL_ID_HINTS: Record<ExtraPixelPlatform, string> = {
  META: "1234567890123456",
  TIKTOK: "C1ABCDEFGHIJKLMNOP",
  X: "o1abc2def",
  GA4: "G-XXXXXXXXXX",
  GOOGLE_ADS: "AW-123456789",
};

const ERROR_TEXT: Record<string, string> = {
  INVALID_PLATFORM: "اختر المنصة",
  INVALID_NAME: `أدخل اسمًا واضحًا للبكسل، حتى ${EXTRA_PIXEL_NAME_MAX_LENGTH} حرفًا`,
  INVALID_PIXEL_ID: "صيغة المعرّف غير صحيحة لهذه المنصة",
  INVALID_ENABLED: "قيمة التفعيل غير صالحة",
  NOTHING_TO_UPDATE: "لا توجد تغييرات للحفظ",
  DUPLICATE_PIXEL: "هذا البكسل مُضاف بالفعل لنفس المنصة",
  NOT_FOUND: "البكسل غير موجود. حدّث الصفحة وأعد المحاولة",
};

function errorText(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const code = error.response?.data?.error;
    if (typeof code === "string" && ERROR_TEXT[code]) return dt(ERROR_TEXT[code]);
  }
  return dt(fallback);
}

function platformLabel(platform: string): string {
  return (EXTRA_PIXEL_PLATFORMS as readonly string[]).includes(platform)
    ? EXTRA_PIXEL_PLATFORM_LABELS[platform as ExtraPixelPlatform]
    : platform;
}

export function ExtraPixelsManager({ canManage }: { canManage: boolean }) {
  const formId = useId();
  const [rows, setRows] = useState<PixelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ platform: ExtraPixelPlatform; name: string; pixelId: string }>({
    platform: "META",
    name: "",
    pixelId: "",
  });
  const [editing, setEditing] = useState<{ id: string; name: string; pixelId: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get<{ pixels: PixelRow[] }>("/api/admin/tracking/pixels");
      setRows(res.data.pixels);
    } catch {
      toast.error(dt("فشل تحميل البكسلات الإضافية"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => platformLabel(a.platform).localeCompare(platformLabel(b.platform)) || a.name.localeCompare(b.name)),
    [rows],
  );

  async function add() {
    if (!draft.name.trim() || !draft.pixelId.trim()) {
      toast.error(dt("أدخل اسم البكسل ومعرّفه"));
      return;
    }
    setAdding(true);
    try {
      await axios.post("/api/admin/tracking/pixels", {
        platform: draft.platform,
        name: draft.name.trim(),
        pixelId: draft.pixelId.trim(),
      });
      setDraft((d) => ({ ...d, name: "", pixelId: "" }));
      toast.success(dt("تمت إضافة البكسل"));
      await load();
    } catch (error) {
      toast.error(errorText(error, "فشلت إضافة البكسل"));
    } finally {
      setAdding(false);
    }
  }

  async function toggleEnabled(row: PixelRow) {
    setBusyId(row.id);
    try {
      await axios.patch(`/api/admin/tracking/pixels/${row.id}`, { enabled: !row.enabled });
      await load();
    } catch (error) {
      toast.error(errorText(error, "فشل تغيير حالة البكسل"));
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      await axios.patch(`/api/admin/tracking/pixels/${editing.id}`, {
        name: editing.name.trim(),
        pixelId: editing.pixelId.trim(),
      });
      setEditing(null);
      toast.success(dt("تم حفظ التعديل"));
      await load();
    } catch (error) {
      toast.error(errorText(error, "فشل حفظ التعديل"));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(row: PixelRow) {
    if (!window.confirm(dt("حذف البكسل «{0}» من المواقع؟ لن يُحمَّل بعد الآن.", [row.name]))) return;
    setBusyId(row.id);
    try {
      await axios.delete(`/api/admin/tracking/pixels/${row.id}`);
      toast.success(dt("تم حذف البكسل"));
      await load();
    } catch (error) {
      toast.error(errorText(error, "فشل حذف البكسل"));
    } finally {
      setBusyId(null);
    }
  }

  const inputId = (name: string) => `${formId}-${name}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{dt("بكسلات إضافية")}</CardTitle>
        <CardDescription>
          {dt("أضف أي عدد من البكسلات لنفس المنصة، وسمِّ كل بكسل باسم يميّزه. {0} بكسل حاليًا.", [rows.length])}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-xs leading-6 text-slate-600">
          {dt("تُحمَّل البكسلات المفعّلة في المتصفح مع البكسل الأساسي لنفس المنصة، ويصل إليها الحدث نفسه. لا تُرسل أسماؤها إلى الموقع. أحداث الخادم (Conversions API) تبقى على البكسل الأساسي في الأعلى.")}
        </p>

        {canManage ? (
          <div className="grid gap-3 rounded-lg border bg-slate-50 p-3 md:grid-cols-[10rem_1fr_1fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor={inputId("platform")} className="text-xs text-slate-600">{dt("المنصة")}</Label>
              <select
                id={inputId("platform")}
                value={draft.platform}
                disabled={adding}
                onChange={(e) => setDraft((d) => ({ ...d, platform: e.target.value as ExtraPixelPlatform }))}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              >
                {EXTRA_PIXEL_PLATFORMS.map((p) => (
                  <option key={p} value={p}>{EXTRA_PIXEL_PLATFORM_LABELS[p]}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={inputId("name")} className="text-xs text-slate-600">{dt("اسم البكسل (للتمييز في لوحة التحكم)")}</Label>
              <Input
                id={inputId("name")}
                value={draft.name}
                maxLength={EXTRA_PIXEL_NAME_MAX_LENGTH}
                disabled={adding}
                placeholder={dt("مثال: حملة رمضان - فيسبوك")}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={inputId("pixel")} className="text-xs text-slate-600">{dt("معرّف البكسل")}</Label>
              <Input
                id={inputId("pixel")}
                dir="ltr"
                className="font-mono text-xs"
                value={draft.pixelId}
                disabled={adding}
                placeholder={PIXEL_ID_HINTS[draft.platform]}
                onChange={(e) => setDraft((d) => ({ ...d, pixelId: e.target.value }))}
              />
            </div>
            <Button type="button" onClick={add} disabled={adding} className="gap-2">
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {dt("إضافة البكسل")}
            </Button>
          </div>
        ) : null}

        {loading ? (
          <div className="flex min-h-[80px] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : sorted.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-slate-500">{dt("لا توجد بكسلات إضافية بعد.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="border-b bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="p-3 text-start">{dt("الاسم")}</th>
                  <th className="p-3 text-start">{dt("المنصة")}</th>
                  <th className="p-3 text-start">{dt("معرّف البكسل")}</th>
                  <th className="p-3 text-center">{dt("مفعّل")}</th>
                  <th className="p-3 text-center">{dt("إجراءات")}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((row) => {
                  const isEditing = editing?.id === row.id;
                  const busy = busyId === row.id;
                  return (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="p-3 font-bold text-slate-800">
                        {isEditing ? (
                          <Input
                            aria-label={dt("اسم البكسل")}
                            value={editing.name}
                            maxLength={EXTRA_PIXEL_NAME_MAX_LENGTH}
                            onChange={(e) => setEditing((c) => (c ? { ...c, name: e.target.value } : c))}
                          />
                        ) : row.name}
                      </td>
                      <td className="p-3 text-slate-600">{platformLabel(row.platform)}</td>
                      <td className="p-3 font-mono text-xs text-slate-600">
                        {isEditing ? (
                          <Input
                            aria-label={dt("معرّف البكسل")}
                            dir="ltr"
                            className="font-mono text-xs"
                            value={editing.pixelId}
                            onChange={(e) => setEditing((c) => (c ? { ...c, pixelId: e.target.value } : c))}
                          />
                        ) : <span dir="ltr">{row.pixelId}</span>}
                      </td>
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          aria-label={dt("تفعيل البكسل {0}", [row.name])}
                          checked={row.enabled}
                          disabled={!canManage || busy || isEditing}
                          onChange={() => toggleEnabled(row)}
                        />
                      </td>
                      <td className="p-3 text-center">
                        {canManage ? (
                          isEditing ? (
                            <div className="flex justify-center gap-2">
                              <Button type="button" size="sm" onClick={saveEdit} disabled={busy}>{dt("حفظ")}</Button>
                              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)} disabled={busy}>{dt("إلغاء")}</Button>
                            </div>
                          ) : (
                            <div className="flex justify-center gap-2">
                              <Button type="button" size="sm" variant="outline" className="gap-1" disabled={busy} onClick={() => setEditing({ id: row.id, name: row.name, pixelId: row.pixelId })}>
                                <Pencil className="h-3.5 w-3.5" />{dt("تعديل")}
                              </Button>
                              <Button type="button" size="sm" variant="outline" className="gap-1 text-rose-700" disabled={busy} onClick={() => remove(row)}>
                                <Trash2 className="h-3.5 w-3.5" />{dt("حذف")}
                              </Button>
                            </div>
                          )
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
