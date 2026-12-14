'use client';

import { useState, useEffect } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogFooter, AlertDialogTitle, AlertDialogDescription } from '@/components/ui/alert-dialog';
import { DeleteDonationDialog } from '@/components/dashboard/donations/DeleteDonationDialog';
import { csvLine } from '@/lib/dashboard/csv-cell';
import { useDebounce } from 'use-debounce';
import axios from 'axios';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Search,
  Trash2,
  Eye,
  ArrowUpDown,
  Download,
  MoreVertical,
  Link2,
  HandHeart,
  ArrowDown,
  ArrowUp,
  RefreshCw,
} from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { PageHeaderSkeleton, FilterBarSkeleton, TableSkeleton } from '@/components/dashboard/skeletons';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { Link, useRouter } from "@/i18n/routing";
import { toast } from 'react-hot-toast';
import DonationCountryFlag from '@/components/DonationCountryFlag';
import { DonorAccountBadge } from '@/components/dashboard/DonorAccountBadge';
import DonationDetailsDialog, { type DonationDetailsTarget } from '@/components/dashboard/DonationDetailsDialog';

interface Donation {
  id: string;
  amount: number;
  amountUSD: number;
  currency: string;
  teamSupport: number;
  coverFees: boolean;
  fees: number;
  totalAmount: number;
  donorCountryCode?: string | null;
  donorId: string;
  donor: {
    id: string;
    name: string;
    email: string;
    image: string;
    accountStatus?: import("@/lib/dashboard/donor-account").DonorAccountStatus;
  };
  status: 'ACTIVE' | 'INACTIVE';
  /** Set once the donation is settled; settled donations cannot be deleted (edit them instead). */
  paidAt?: string | null;
  paymentMethod: string | null;
  createdAt: string;
  items: {
    campaign: {
      id: string;
      title: string;
      images: string[];
    };
    amount: number;
    amountUSD: number;
  }[];
}

export default function DonationsPage() {
  const router = useRouter();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<keyof Donation>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [itemsPerPage] = useState(10);
  const [selectedDonations, setSelectedDonations] = useState<string[]>([]);
  const [deleteLoading, setDeleteLoading] = useState(false);
  // «عرض» opens the gateway details popup in place (ported from Minber al-Aqsa).
  const [viewingDonation, setViewingDonation] = useState<DonationDetailsTarget | null>(null);
  // Single delete goes through DeleteDonationDialog (typed confirmation); bulk through BulkDeleteDialog.
  const [deleteTarget, setDeleteTarget] = useState<Donation | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Search and the date/amount sort run on the server, across every page — the page used to
  // filter only the ten rows it had loaded, so donations on other pages never matched.
  const [debouncedSearch] = useDebounce(searchQuery.trim(), 350);
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);
  const serverSort = sortField === 'totalAmount' ? 'amount' : sortField === 'createdAt' ? 'date' : null;
  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await axios.get('/api/donations', {
          params: {
            page,
            limit: itemsPerPage,
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
            ...(serverSort ? { sortBy: serverSort, sortOrder: sortDirection } : {}),
          },
        });
        setDonations(response.data.donations);
        setTotalPages(response.data.pagination.pages);
      } catch (error) {
        console.error('Error fetching donations:', error);
        toast.error('Failed to fetch donations');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [page, debouncedSearch, serverSort, sortDirection, itemsPerPage]);
  useEffect(() => {
    setSelectedDonations([]);
  }, [page, debouncedSearch, serverSort, sortDirection]);

  const handleSort = (field: keyof Donation) => {
    if (field === sortField) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortableHeader = (label: string, field: keyof Donation) => (
    <TableHead
      className="text-right"
      aria-sort={sortField === field ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => handleSort(field)}
        className="inline-flex min-h-9 items-center gap-1.5 text-start hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        aria-label={`ترتيب حسب ${label}`}
      >
        {label}
        {sortField === field
          ? sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          : <ArrowUpDown className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />}
      </button>
    </TableHead>
  );

  const removeDonationsFromList = (ids: string[]) => {
    setDonations((current) => current.filter((donation) => !ids.includes(donation.id)));
    setSelectedDonations((current) => current.filter((id) => !ids.includes(id)));
  };

  const selectedRows = donations.filter((donation) => selectedDonations.includes(donation.id));
  const bulkDeletable = selectedRows.filter((donation) => donation.paidAt == null);
  const bulkSettledSkipped = selectedRows.length - bulkDeletable.length;

  const handleBulkDelete = async () => {
    const ids = bulkDeletable.map((donation) => donation.id);
    setDeleteLoading(true);
    try {
      // Each delete stands alone: the server refuses settled donations (409), so report what
      // went through and what was refused instead of one failure for the whole batch.
      const results = await Promise.allSettled(ids.map((id) => axios.delete(`/api/donations/${id}`)));
      const done = ids.filter((_, i) => results[i].status === 'fulfilled');
      const refused = ids.length - done.length;
      removeDonationsFromList(done);
      if (done.length) toast.success(`حُذف ${done.length} تبرع`);
      if (refused) toast.error(`تعذّر حذف ${refused} تبرع — ما زالت محددة`);
    } finally {
      setDeleteLoading(false);
      setBulkDeleteOpen(false);
    }
  };

  // The server already filtered, sorted (date/amount) and paged. Other columns sort within the
  // page, empty values last whichever the direction.
  const filteredDonations = serverSort
    ? donations
    : [...donations].sort((a, b) => {
        const x = a[sortField];
        const y = b[sortField];
        const ex = x === null || x === undefined || x === '';
        const ey = y === null || y === undefined || y === '';
        if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
        const c = String(x).localeCompare(String(y), 'ar', { numeric: true });
        return sortDirection === 'asc' ? c : -c;
      });

  // The server returns exactly one page; slicing it again emptied every page after the first.
  const paginatedDonations = filteredDonations;

  // Exports every row matching the current search and date sort, read from the server page by
  // page, up to EXPORT_CAP rows. The truncation flag tells the admin when the file is partial.
  const EXPORT_CAP = 2000;
  const exportToCSV = async () => {
    setExporting(true);
    try {
      const rows: Donation[] = [];
      let pages = 1;
      let total = 0;
      for (let p = 1; p <= pages && rows.length < EXPORT_CAP; p++) {
        const res = await axios.get('/api/donations', {
          params: {
            page: p,
            limit: 100,
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
            ...(serverSort ? { sortBy: serverSort, sortOrder: sortDirection } : {}),
          },
        });
        pages = res.data.pagination.pages;
        total = res.data.pagination.total;
        rows.push(...(res.data.donations as Donation[]));
      }
      const exported = rows.slice(0, EXPORT_CAP);
      const truncated = total > exported.length;

      const headers = ['Amount', 'Currency', 'Status', 'Type', 'Payment Method', 'Created At', 'Donor Name', 'Donor Email', 'Campaigns'];
      const lines = [
        csvLine(headers),
        ...exported.map((donation) =>
          csvLine([
            donation.totalAmount,
            donation.currency,
            donation.status,
            (donation as { type?: string }).type === 'MONTHLY' ? 'Monthly' : 'One-time',
            donation.paymentMethod,
            new Date(donation.createdAt),
            donation.donor?.name ?? '',
            donation.donor?.email ?? '',
            donation.items.map((item) => item.campaign.title).join('; '),
          ])
        ),
      ];

      // UTF-8 BOM so Excel reads the Arabic names correctly.
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `donations_${format(new Date(), 'yyyy-MM-dd')}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);

      if (truncated) {
        toast(`تم تصدير أول ${exported.length} من ${total} تبرعًا (الحد الأقصى ${EXPORT_CAP}). ضيّق البحث لتصدير الباقي.`);
      } else {
        toast.success(`تم تصدير ${exported.length} تبرعًا`);
      }
    } catch (error) {
      console.error('Error exporting donations:', error);
      toast.error('فشل تصدير التبرعات');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="التبرعات"
        description="إدارة تبرعات التبرع"
        icon={HandHeart}
        actions={
          <Button
            onClick={() => router.push('/dashboard/donations/new')}
            className="bg-brand hover:bg-brand-dark gap-2"
          >
            <Plus className="w-4 h-4" />
            تسجيل تبرع
          </Button>
        }
      />

      {/* Filters Section */}
      <Card className="p-4">
        <div className="flex flex-col gap-4">
          <div className="flex gap-4">
            <div className="relative flex-1">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <Input
                placeholder="البحث في التبرعات..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pe-4 ps-10"
              />
            </div>
            {selectedDonations.length > 0 && (
              <Button
                variant="destructive"
                className="gap-2"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={deleteLoading}
              >
                {deleteLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                حذف المحدد ({selectedDonations.length})
              </Button>
            )}
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => void exportToCSV()}
              disabled={exporting}
              title={`يصدّر حتى ${EXPORT_CAP} تبرعًا مطابقًا للبحث`}
            >
              {exporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              تصدير CSV
            </Button>
          </div>
        </div>
      </Card>

      {/* Donations Table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[50px]">
                <input
                  type="checkbox"
                  checked={paginatedDonations.length > 0 && paginatedDonations.every((donation) => selectedDonations.includes(donation.id))}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedDonations(paginatedDonations.map(d => d.id));
                    } else {
                      setSelectedDonations([]);
                    }
                  }}
                  className="w-5 h-5 rounded border border-gray-300 text-brand focus:ring-brand"
                />
              </TableHead>
              <TableHead className="text-right">المتبرع</TableHead>
              <TableHead className="w-10 px-2 text-center">
                <span className="sr-only">دولة المتبرع</span>
              </TableHead>
              {sortableHeader("المبلغ", "totalAmount")}
              <TableHead className="text-right">العملة</TableHead>
              {sortableHeader("طريقة الدفع", "paymentMethod")}
              {sortableHeader("التاريخ", "createdAt")}
              <TableHead className="text-right">المشاريع</TableHead>
              <TableHead className="text-center">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedDonations.map((donation) => (
              <TableRow key={donation.id}>
                <TableCell>
                  <input
                    type="checkbox"
                    checked={selectedDonations.includes(donation.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedDonations([...selectedDonations, donation.id]);
                      } else {
                        setSelectedDonations(selectedDonations.filter(id => id !== donation.id));
                      }
                    }}
                    className="rounded border-gray-300"
                  />
                </TableCell>
                <TableCell className="font-medium">
                <div className="flex items-center gap-2">
  {donation.donor.image ? (
    <img
      src={donation.donor.image}
      alt={donation.donor.name ?? ""}
      className="w-8 h-8 rounded-full"
    />
  ) : (
    <div className="w-8 h-8 rounded-full bg-brand flex items-center justify-center text-white font-medium">
      {(donation.donor.name || donation.donor.email || "?").charAt(0).toUpperCase()}
    </div>
  )}
  <div>
    <p className="flex flex-wrap items-center gap-1 text-sm font-medium">{donation.donor.name || "—"}<DonorAccountBadge status={donation.donor.accountStatus} /></p>
    <p className="text-xs text-gray-500">{donation.donor.email}</p>
  </div>
</div>

                </TableCell>
                <TableCell className="w-10 px-2 text-center align-middle">
                  <DonationCountryFlag countryCode={donation.donorCountryCode} />
                </TableCell>
                <TableCell>{donation.totalAmount.toLocaleString()}</TableCell>
                <TableCell>{donation.currency}</TableCell>
                <TableCell>{donation.paymentMethod || '—'}</TableCell>
                <TableCell>
                  {format(new Date(donation.createdAt), 'PPP', { locale: ar })}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    {donation.items.map((item) => (
                      <Link href={`/campaign/${(item.campaign as { slug?: string | null }).slug || item.campaign.id}`} key={item.campaign.id} className="text-sm text-brand flex gap-2">
                        <Link2 className='w-5 h-5 text-brand' />
                        {item.campaign.title}
                      </Link>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex justify-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="إجراءات">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>إجراءات</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => setViewingDonation(donation)}>
                          <Eye className="w-4 h-4 ml-2" />
                          عرض
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-red-600"
                          disabled={deleteLoading || donation.paidAt != null}
                          title={donation.paidAt != null ? 'التبرع مُسدّد — عدّله بدلًا من حذفه' : undefined}
                          onClick={() => setDeleteTarget(donation)}
                        >
                          <Trash2 className="w-4 h-4 ml-2" />
                          حذف
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {/* Pagination */}
        <div className="flex items-center justify-between p-4">
          <div className="text-sm text-gray-600">
            Showing {filteredDonations.length ? ((page - 1) * itemsPerPage) + 1 : 0} to {((page - 1) * itemsPerPage) + filteredDonations.length} · page {page} of {Math.max(totalPages, 1)}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page - 1)}
              disabled={page === 1}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage(page + 1)}
              disabled={page >= totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
      {deleteTarget && (
        <DeleteDonationDialog
          row={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => removeDonationsFromList([deleteTarget.id])}
        />
      )}
      {bulkDeleteOpen && (
        <BulkDeleteDialog
          count={bulkDeletable.length}
          settledSkipped={bulkSettledSkipped}
          busy={deleteLoading}
          onCancel={() => setBulkDeleteOpen(false)}
          onConfirm={() => void handleBulkDelete()}
        />
      )}
      <DonationDetailsDialog
        open={viewingDonation !== null}
        onOpenChange={(open) => { if (!open) setViewingDonation(null); }}
        mode="payment"
        donation={viewingDonation}
      />
    </div>
  );
}

const LoadingSkeleton = () => (
  <div>
    <PageHeaderSkeleton />
    <FilterBarSkeleton />
    <TableSkeleton rows={8} columns={6} />
  </div>
);

/**
 * Typed-confirmation for bulk delete, same pattern as DeleteDonationDialog: the admin must type
 * the number of donations that will be deleted before the button unlocks.
 */
function BulkDeleteDialog({
  count,
  settledSkipped,
  busy,
  onCancel,
  onConfirm,
}: {
  count: number;
  settledSkipped: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState('');
  const matches = count > 0 && typed.trim() === String(count);
  return (
    <AlertDialog open onOpenChange={(open) => (!open && !busy ? onCancel() : null)}>
      <AlertDialogContent className="max-w-md" dir="rtl">
        <AlertDialogHeader className="text-right sm:text-right">
          <div className="mx-auto mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <AlertDialogTitle className="text-rose-900">تأكيد حذف التبرعات المحددة</AlertDialogTitle>
          <AlertDialogDescription className="text-slate-600 leading-relaxed">
            هذا الإجراء لا يمكن التراجع عنه. سيتم حذف التبرعات غير المُسدّدة نهائيًا.
            {settledSkipped > 0 && ` ${settledSkipped} تبرع مُسدّد لن يُحذف — عدّله بدلًا من حذفه.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-1 text-right">
          <label className="block text-xs font-medium text-slate-700">
            للتأكيد، اكتب عدد التبرعات التي سيتم حذفها (<span dir="ltr">{count}</span>):
          </label>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus
            dir="ltr"
            placeholder={String(count)}
            disabled={busy}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-right focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-100"
          />
        </div>
        <AlertDialogFooter className="!justify-between flex-row-reverse">
          <Button type="button" variant="destructive" disabled={!matches || busy} onClick={onConfirm} className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50">
            {busy ? <><Loader2 className="h-4 w-4 animate-spin ms-2" />جاري الحذف...</> : 'حذف نهائيًا'}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            إلغاء
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

