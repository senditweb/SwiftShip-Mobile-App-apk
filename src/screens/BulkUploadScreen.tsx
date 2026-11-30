import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Layers,
  Package,
  RefreshCw,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { api, getApiErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth-store';
import { useAppRouter } from '../lib/router';
import type { PaymentMethod } from '../lib/types';

interface RawRowData {
  orderNumber?: string | number;
  paymentMethod?: string;
  receiverName?: string;
  receiverPhone?: string | number;
  receiverAddress?: string;
  receiverCity?: string;
  receiverState?: string;
  receiverPincode?: string | number;
  pickupLocation?: string;
  weight?: string | number;
  length?: string | number;
  width?: string | number;
  height?: string | number;
  orderAmount?: string | number;
  codAmount?: string | number;
  itemName?: string;
  itemQuantity?: string | number;
  [key: string]: unknown;
}

interface ValidatedRow {
  rowIndex: number;
  data: {
    orderNumber: string;
    paymentMethod: PaymentMethod;
    receiverName: string;
    receiverPhone: string;
    receiverAddress: string;
    receiverCity: string;
    receiverState: string;
    receiverPincode: string;
    pickupLocation: string;
    weight: number;
    length: number;
    width: number;
    height: number;
    orderAmount: number;
    codAmount: number;
    itemName: string;
    itemQuantity: number;
  };
  errors: string[];
}

interface UploadResult {
  rowIndex: number;
  orderNumber: string;
  receiverName: string;
  success: boolean;
  orderId?: string;
  error?: string;
}

const SAMPLE_TEMPLATE_ROWS: RawRowData[] = [
  {
    orderNumber: 'ORD-1001',
    paymentMethod: 'COD',
    receiverName: 'Aarav Sharma',
    receiverPhone: '9876543210',
    receiverAddress: 'Plot 42, Green Park Avenue, Near Metro Station',
    receiverCity: 'New Delhi',
    receiverState: 'Delhi',
    receiverPincode: '110016',
    pickupLocation: 'Main Warehouse',
    weight: 0.5,
    length: 15,
    width: 10,
    height: 5,
    orderAmount: 1499,
    codAmount: 1499,
    itemName: 'Cotton Casual Shirt',
    itemQuantity: 1,
  },
  {
    orderNumber: 'ORD-1002',
    paymentMethod: 'PREPAID',
    receiverName: 'Priya Patel',
    receiverPhone: '9123456789',
    receiverAddress: 'Flat 5B, Skyline Residency, SG Highway',
    receiverCity: 'Ahmedabad',
    receiverState: 'Gujarat',
    receiverPincode: '380015',
    pickupLocation: 'Main Warehouse',
    weight: 0.8,
    length: 20,
    width: 15,
    height: 10,
    orderAmount: 2200,
    codAmount: 0,
    itemName: 'Wireless Bluetooth Earbuds',
    itemQuantity: 1,
  },
];

export const BulkUploadScreen: React.FC = () => {
  const { navigate, goBack } = useAppRouter();
  const { tenantId } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [validatedRows, setValidatedRows] = useState<ValidatedRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadResults, setUploadResults] = useState<UploadResult[]>([]);
  const [hasCompleted, setHasCompleted] = useState(false);

  // Download Sample Excel Template
  const handleDownloadTemplate = () => {
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(SAMPLE_TEMPLATE_ROWS);

      // Set column widths for readability
      ws['!cols'] = [
        { wch: 14 }, // orderNumber
        { wch: 16 }, // paymentMethod
        { wch: 18 }, // receiverName
        { wch: 14 }, // receiverPhone
        { wch: 36 }, // receiverAddress
        { wch: 16 }, // receiverCity
        { wch: 16 }, // receiverState
        { wch: 14 }, // receiverPincode
        { wch: 18 }, // pickupLocation
        { wch: 12 }, // weight
        { wch: 10 }, // length
        { wch: 10 }, // width
        { wch: 10 }, // height
        { wch: 14 }, // orderAmount
        { wch: 14 }, // codAmount
        { wch: 24 }, // itemName
        { wch: 14 }, // itemQuantity
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Orders');
      XLSX.writeFile(wb, 'swiftship_bulk_order_template.xlsx');
    } catch (e) {
      console.error('Error generating template:', e);
      // Fallback CSV download
      const headers = Object.keys(SAMPLE_TEMPLATE_ROWS[0]).join(',');
      const rows = SAMPLE_TEMPLATE_ROWS.map((r) =>
        Object.values(r)
          .map((v) => `"${v}"`)
          .join(',')
      ).join('\n');
      const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'swiftship_bulk_order_template.csv';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  // Parse uploaded file
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Guard against memory exhaustion
    if (file.size > 10 * 1024 * 1024) {
      setParseError('Spreadsheet file exceeds the 10MB limit. Please upload a smaller file.');
      return;
    }

    setParseError(null);
    setHasCompleted(false);
    setUploadResults([]);
    setUploadProgress(0);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setParseError('The uploaded workbook contains no sheets.');
        return;
      }

      const rawRows = XLSX.utils.sheet_to_json<RawRowData>(wb.Sheets[firstSheetName]);
      if (rawRows.length === 0) {
        setParseError('The uploaded sheet does not contain any data rows.');
        return;
      }

      // DoS guard: limit rows per batch
      if (rawRows.length > 500) {
        setParseError('Spreadsheet exceeds the maximum limit of 500 orders per batch. Please upload in smaller batches.');
        return;
      }

      // Defend against prototype pollution by sanitizing keys
      const sanitizedRows = rawRows.map((raw) => {
        const clean: Record<string, unknown> = {};
        if (raw && typeof raw === 'object') {
          for (const [k, v] of Object.entries(raw)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            clean[k] = v;
          }
        }
        return clean as RawRowData;
      });

      // Validate rows
      const parsed: ValidatedRow[] = sanitizedRows.map((row, idx) => {
        const errors: string[] = [];

        // Required name
        const receiverName = String(row.receiverName ?? row.name ?? row['Customer Name'] ?? '').trim();
        if (!receiverName) errors.push('Receiver name is required');

        // Phone validation (10 digits)
        const rawPhone = String(row.receiverPhone ?? row.phone ?? row['Mobile'] ?? '').replace(/\D/g, '');
        const receiverPhone = rawPhone.length > 10 ? rawPhone.slice(-10) : rawPhone;
        if (!receiverPhone || receiverPhone.length < 10) {
          errors.push('Valid 10-digit phone number is required');
        }

        // Address validation
        const receiverAddress = String(row.receiverAddress ?? row.address ?? row['Delivery Address'] ?? '').trim();
        if (!receiverAddress || receiverAddress.length < 5) {
          errors.push('Full delivery address is required');
        }

        // Pincode validation (6 digits)
        const receiverPincode = String(row.receiverPincode ?? row.pincode ?? row['Pin Code'] ?? '').replace(/\D/g, '').slice(0, 6);
        if (!receiverPincode || receiverPincode.length !== 6) {
          errors.push('6-digit destination pincode is required');
        }

        const receiverCity = String(row.receiverCity ?? row.city ?? 'Metro Area').trim();
        const receiverState = String(row.receiverState ?? row.state ?? 'State').trim();

        // Payment method
        const pmRaw = String(row.paymentMethod ?? row.payment_mode ?? 'COD').trim().toUpperCase();
        const paymentMethod: PaymentMethod = pmRaw.includes('PRE') ? 'PREPAID' : 'COD';

        // Weight
        const weight = Number(row.weight ?? row.weight_kg ?? 0.5) || 0.5;
        if (weight <= 0) errors.push('Weight must be greater than 0 kg');

        // Dimensions
        const length = Number(row.length ?? 10) || 10;
        const width = Number(row.width ?? 10) || 10;
        const height = Number(row.height ?? 5) || 5;

        // Amounts
        const orderAmount = Number(row.orderAmount ?? row.order_value ?? 500) || 500;
        const codAmount = paymentMethod === 'COD' ? Number(row.codAmount ?? orderAmount) || orderAmount : 0;

        // Order Number
        const autoOrderNum = `SW-${Date.now().toString().slice(-6)}-${idx + 1}`;
        const orderNumber = String(row.orderNumber ?? row.order_id ?? autoOrderNum).trim();

        // Item
        const itemName = String(row.itemName ?? row.product_name ?? 'Parcel Goods').trim();
        const itemQuantity = Number(row.itemQuantity ?? 1) || 1;
        const pickupLocation = String(row.pickupLocation ?? 'Primary Warehouse').trim();

        return {
          rowIndex: idx + 1,
          data: {
            orderNumber,
            paymentMethod,
            receiverName,
            receiverPhone,
            receiverAddress,
            receiverCity,
            receiverState,
            receiverPincode,
            pickupLocation,
            weight,
            length,
            width,
            height,
            orderAmount,
            codAmount,
            itemName,
            itemQuantity,
          },
          errors,
        };
      });

      setValidatedRows(parsed);
    } catch (err) {
      console.error('File parsing error:', err);
      setParseError('Unable to read this file. Please verify it is a valid .xlsx or .csv template.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Execute batch creation
  const handleProcessOrders = async () => {
    const validRows = validatedRows.filter((r) => r.errors.length === 0);
    if (validRows.length === 0) return;

    setIsUploading(true);
    setUploadProgress(0);
    const results: UploadResult[] = [];

    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      try {
        const payload = {
          ...row.data,
          items: [
            {
              name: row.data.itemName,
              quantity: row.data.itemQuantity,
              unitPrice: row.data.orderAmount / (row.data.itemQuantity || 1),
            },
          ],
        };

        const res = await api.post('/api/orders', payload);
        const resData = (res.data ?? {}) as Record<string, unknown>;
        const orderObj = ((resData.data ?? resData.order ?? resData) || {}) as Record<string, unknown>;
        const orderId = String(orderObj.id ?? orderObj.orderNumber ?? row.data.orderNumber);

        results.push({
          rowIndex: row.rowIndex,
          orderNumber: row.data.orderNumber,
          receiverName: row.data.receiverName,
          success: true,
          orderId,
        });
      } catch (err) {
        results.push({
          rowIndex: row.rowIndex,
          orderNumber: row.data.orderNumber,
          receiverName: row.data.receiverName,
          success: false,
          error: getApiErrorMessage(err) || 'Failed to create order',
        });
      }

      setUploadProgress(Math.round(((i + 1) / validRows.length) * 100));
      setUploadResults([...results]);
    }

    setIsUploading(false);
    setHasCompleted(true);
  };

  const totalRowsCount = validatedRows.length;
  const validRowsCount = validatedRows.filter((r) => r.errors.length === 0).length;
  const invalidRowsCount = totalRowsCount - validRowsCount;
  const successfulCreations = uploadResults.filter((r) => r.success).length;

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2 mb-1.5">
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#111827]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-semibold text-blue-700">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Batch Upload</span>
            </div>
          </div>
          <h1 className="font-display text-2xl font-bold text-[#111827] tracking-tight">
            Bulk Order Upload
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Import and dispatch shipments at once using Excel (.xlsx) or CSV
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#D1D5DB] bg-white text-xs font-semibold text-[#374151] flex items-center gap-2 hover:bg-[#F9FAFB] transition shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Download Sample Template</span>
          </button>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 shadow-xs">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="hidden"
          id="bulk-file-input"
        />

        <div
          onClick={() => fileInputRef.current?.click()}
          className="cursor-pointer border-2 border-dashed border-[#D1D5DB] hover:border-blue-500 rounded-2xl p-8 flex flex-col items-center justify-center text-center bg-[#F9FAFB] hover:bg-blue-50/20 transition group"
        >
          <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mb-3 group-hover:scale-105 transition">
            <UploadCloud className="w-7 h-7" />
          </div>
          <h3 className="font-display text-sm font-bold text-[#111827]">
            {fileName ? fileName : 'Choose Excel or CSV file to upload'}
          </h3>
          <p className="text-xs text-[#6B7280] mt-1 max-w-sm">
            Drag and drop your prepared spreadsheet or browse from your device. Supported formats: <strong>.xlsx, .xls, .csv</strong>
          </p>
          <button
            type="button"
            className="mt-4 px-4 py-2 rounded-xl bg-white border border-[#D1D5DB] text-xs font-semibold text-[#374151] group-hover:border-blue-500 transition shadow-xs"
          >
            Select Spreadsheet File
          </button>
        </div>

        {parseError && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Validation & Preview Section */}
      {validatedRows.length > 0 && !hasCompleted && (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 sm:p-6 shadow-xs space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Spreadsheet Preview &amp; Verification
              </h2>
              <p className="text-xs text-[#6B7280] truncate">
                {totalRowsCount} rows parsed from <strong>{fileName}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                  {validRowsCount} Valid
                </span>
                {invalidRowsCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                    {invalidRowsCount} Errors
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleProcessOrders}
                disabled={isUploading || validRowsCount === 0}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs disabled:opacity-60"
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing {uploadProgress}%</span>
                  </>
                ) : (
                  <>
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Create {validRowsCount} Orders</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Progress Bar when uploading */}
          {isUploading && (
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between text-xs font-medium text-[#6B7280]">
                <span>Creating shipments...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full bg-[#E5E7EB] h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Preview Table */}
          <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0 max-h-96">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-[#F9FAFB] text-[#6B7280] font-semibold border-b border-[#E5E7EB] sticky top-0">
                <tr>
                  <th className="px-3 py-2.5">Row</th>
                  <th className="px-3 py-2.5">Order #</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Destination</th>
                  <th className="px-3 py-2.5">Weight</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Amount</th>
                  <th className="px-3 py-2.5">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {validatedRows.map((r) => {
                  const hasErr = r.errors.length > 0;
                  return (
                    <tr
                      key={r.rowIndex}
                      className={hasErr ? 'bg-rose-50/40' : 'hover:bg-[#F9FAFB]'}
                    >
                      <td className="px-3 py-2 font-mono text-[#6B7280]">{r.rowIndex}</td>
                      <td className="px-3 py-2 font-mono font-medium text-[#111827]">
                        {r.data.orderNumber}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#111827]">{r.data.receiverName}</p>
                        <p className="text-[11px] text-[#6B7280] font-mono">{r.data.receiverPhone}</p>
                      </td>
                      <td className="px-3 py-2">
                        <p className="text-[#111827] truncate max-w-[160px]">{r.data.receiverAddress}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {r.data.receiverCity}, {r.data.receiverPincode}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-mono">{r.data.weight} kg</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            r.data.paymentMethod === 'COD'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {r.data.paymentMethod}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold">
                        ₹{r.data.orderAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-3 py-2">
                        {hasErr ? (
                          <div className="text-[11px] text-rose-700 font-medium">
                            {r.errors.join('; ')}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ready</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Completion & Execution Results */}
      {hasCompleted && (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 sm:p-6 shadow-xs space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Bulk Order Batch Completed
                </h2>
                <p className="text-xs text-[#6B7280]">
                  {successfulCreations} of {uploadResults.length} orders successfully created in SwiftShip
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setValidatedRows([]);
                  setFileName(null);
                  setHasCompleted(false);
                }}
                className="px-3.5 py-2 rounded-xl border border-[#D1D5DB] text-xs font-semibold text-[#374151] hover:bg-[#F9FAFB]"
              >
                Upload Another File
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'orders' })}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
              >
                <span>View Orders Dashboard</span>
              </button>
            </div>
          </div>

          <div className="border border-[#E5E7EB] rounded-xl overflow-x-auto max-w-full min-w-0 max-h-80">
            <table className="w-full text-left text-xs min-w-[520px]">
              <thead className="bg-[#F9FAFB] text-[#6B7280] font-semibold border-b border-[#E5E7EB]">
                <tr>
                  <th className="px-3 py-2.5">Row</th>
                  <th className="px-3 py-2.5">Order Number</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Created ID</th>
                  <th className="px-3 py-2.5">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {uploadResults.map((res) => (
                  <tr key={res.rowIndex} className="hover:bg-[#F9FAFB]">
                    <td className="px-3 py-2 font-mono text-[#6B7280]">{res.rowIndex}</td>
                    <td className="px-3 py-2 font-mono font-medium text-[#111827]">
                      {res.orderNumber}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#111827]">
                      {res.receiverName}
                    </td>
                    <td className="px-3 py-2 font-mono text-blue-600">
                      {res.orderId || '—'}
                    </td>
                    <td className="px-3 py-2">
                      {res.success ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Created</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-rose-700 font-medium">
                          {res.error || 'Failed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
