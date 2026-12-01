'use client';

import { useState, useEffect } from 'react';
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

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this donation?')) return;

    setDeleteLoading(true);
    try {
      await axios.delete(`/api/donations/${id}`);
      setDonations((current) => current.filter((donation) => donation.id !== id));
      toast.success('Donation deleted successfully');
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        toast.error('Paid donations cannot be deleted. Edit it instead.');
      } else {
        console.error('Error deleting donation:', error);
        toast.error('Failed to delete donation');
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedDonations.length} donations?`)) return;

    setDeleteLoading(true);
    try {
      // Each delete stands alone: report what went through and what was refused, instead of a
      // single failure message while most of the batch was in fact deleted.
      const results = await Promise.allSettled(selectedDonations.map(id => axios.delete(`/api/donations/${id}`)));
      const done = selectedDonations.filter((_, i) => results[i].status === 'fulfilled');
      const refused = selectedDonations.length - done.length;
      setDonations(donations.filter(donation => !done.includes(donation.id)));
      setSelectedDonations(selectedDonations.filter(id => !done.includes(id)));
      if (done.length) toast.success(`حُذف ${done.length} تبرع`);
      if (refused) toast.error(`تعذّر حذف ${refused} تبرع — ما زالت محددة`);
    } finally {
      setDeleteLoading(false);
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

  const exportToCSV = () => {
    const headers = ['Amount', 'Currency', 'Status', 'Type', 'Payment Method', 'Created At', 'Donor Name', 'Campaigns'];
    const csvData = filteredDonations.map(donation => [
      donation.totalAmount,
      donation.currency,
      donation.status,
      (donation as { type?: string }).type === 'MONTHLY' ? 'Monthly' : 'One-time',
      donation.paymentMethod,
      format(new Date(donation.createdAt), 'PPP', { locale: ar }),
      donation.donor.name,
      donation.items.map(item => item.campaign.title).join(', '), // Include campaign titles
    ]);

    const csvContent = [headers, ...csvData]
      .map(row => row.join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `donations_${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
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
                onClick={() => void handleBulkDelete()}
                disabled={deleteLoading}
              >
                {deleteLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                حذف المحدد ({selectedDonations.length})
              </Button>
            )}
            <Button
              variant="outline"
              className="gap-2"
              onClick={exportToCSV}
            >
              <Download className="w-4 h-4" />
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
                          disabled={deleteLoading}
                          onClick={() => handleDelete(donation.id)}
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