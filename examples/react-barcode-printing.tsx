/**
 * مثال كامل لطباعة الباركود باستخدام Gloryna Print Agent
 * بديل عن QZ Tray
 */

"use client";

import React, { useState, useCallback, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  CircularProgress,
  Chip,
  IconButton,
} from "@mui/material";
import { 
  Printer, 
  Plus, 
  Minus, 
  Trash2, 
  Check, 
  AlertCircle,
  Package 
} from "lucide-react";

// ============================================
// Types
// ============================================

interface Printer {
  name: string;
  displayName: string;
  isDefault: boolean;
  detectedType?: 'label' | 'receipt' | 'invoice' | 'unknown';
  icon?: string;
  description?: string;
}

interface ItemRow {
  ItemID: string | number;
  ItemName: string;
  Barcode?: string;
  PrintCount: number;
}

interface LabelPrintOptions {
  title?: string;
  subtitle?: string;
  price?: string;
  barcodeValue: string;
  barcodeSymbology?: 'code128' | 'code39' | 'ean13' | 'upca';
  qrText?: string;
  meta?: string;
  printerName?: string;
  size?: string;
  copies?: number;
}

// ============================================
// Custom Hook - useGlorynaAgent
// ============================================

const useGlorynaAgent = (baseUrl = 'http://127.0.0.1:3920') => {
  const [isConnected, setIsConnected] = useState(false);
  const [printers, setPrinters] = useState<Printer[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkConnection = useCallback(async () => {
    try {
      const response = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      
      if (!response.ok) {
        throw new Error('Agent not responding');
      }
      
      const data = await response.json();
      
      if (data.ok) {
        setIsConnected(true);
        setError(null);
        
        // Get printers with analysis
        const printersResponse = await fetch(`${baseUrl}/printers`);
        const printersData = await printersResponse.json();
        
        if (printersData.ok) {
          const enrichedPrinters = printersData.printers.map((printer: any) => {
            const analysis = printersData.analyzed?.find((a: any) => a.name === printer.name);
            return {
              ...printer,
              detectedType: analysis?.detectedType,
              icon: analysis?.icon,
              description: analysis?.description,
            };
          });
          
          setPrinters(enrichedPrinters);
          
          // Auto-select label printer if available
          if (!selectedPrinter) {
            const labelPrinter = enrichedPrinters.find((p: Printer) => p.detectedType === 'label');
            if (labelPrinter) {
              setSelectedPrinter(labelPrinter.name);
            } else if (enrichedPrinters.length > 0) {
              setSelectedPrinter(enrichedPrinters[0].name);
            }
          }
        }
        
        return true;
      }
      
      setIsConnected(false);
      return false;
    } catch (err) {
      setIsConnected(false);
      setError('Gloryna Print Agent غير متصل - تأكد من تشغيل البرنامج');
      return false;
    }
  }, [baseUrl, selectedPrinter]);

  const printLabel = useCallback(async (options: LabelPrintOptions) => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${baseUrl}/print/label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...options,
          printerName: options.printerName || selectedPrinter,
        }),
      });
      
      const data = await response.json();
      
      if (data.ok) {
        setLoading(false);
        return { success: true };
      } else {
        setError(data.error || 'فشلت الطباعة');
        setLoading(false);
        return { success: false, error: data.error };
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'فشلت الطباعة';
      setError(errorMsg);
      setLoading(false);
      return { success: false, error: errorMsg };
    }
  }, [baseUrl, selectedPrinter]);

  const printLabelBatch = useCallback(async (items: LabelPrintOptions[]) => {
    setLoading(true);
    setError(null);
    
    const results = [];
    let successCount = 0;
    let failCount = 0;
    
    for (const item of items) {
      const result = await printLabel(item);
      results.push(result);
      
      if (result.success) {
        successCount++;
      } else {
        failCount++;
      }
      
      // Small delay to avoid overwhelming the printer
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    
    setLoading(false);
    
    return {
      total: items.length,
      success: successCount,
      failed: failCount,
      results,
    };
  }, [printLabel]);

  const testPrint = useCallback(async () => {
    try {
      const response = await fetch(`${baseUrl}/test/label`, {
        method: 'POST',
      });
      
      const data = await response.json();
      return data.ok;
    } catch (err) {
      return false;
    }
  }, [baseUrl]);

  useEffect(() => {
    checkConnection();
    
    // Re-check connection every 5 seconds
    const interval = setInterval(checkConnection, 5000);
    return () => clearInterval(interval);
  }, [checkConnection]);

  return {
    isConnected,
    printers,
    selectedPrinter,
    setSelectedPrinter,
    loading,
    error,
    checkConnection,
    printLabel,
    printLabelBatch,
    testPrint,
  };
};

// ============================================
// Main Component - BarcodePrintDialog
// ============================================

interface BarcodePrintDialogProps {
  open: boolean;
  onClose: () => void;
  selectedItems: ItemRow[];
  lng: "en" | "ar";
}

const BarcodePrintDialog: React.FC<BarcodePrintDialogProps> = ({
  open,
  onClose,
  selectedItems,
  lng,
}) => {
  const {
    isConnected,
    printers,
    selectedPrinter,
    setSelectedPrinter,
    loading,
    error,
    checkConnection,
    printLabelBatch,
    testPrint,
  } = useGlorynaAgent();

  const [labelSize, setLabelSize] = useState("60x40mm");
  const [barcodeSymbology, setBarcodeSymbology] = useState<"code128" | "code39">("code128");
  const [printItems, setPrintItems] = useState<ItemRow[]>([]);

  useEffect(() => {
    if (open) {
      setPrintItems([...selectedItems]);
      checkConnection();
    }
  }, [open, selectedItems, checkConnection]);

  const handlePrintCountChange = (itemId: string | number, delta: number) => {
    setPrintItems(prev =>
      prev.map(item =>
        item.ItemID === itemId
          ? { ...item, PrintCount: Math.max(1, item.PrintCount + delta) }
          : item
      )
    );
  };

  const handlePrint = async () => {
    if (!isConnected) {
      alert(lng === "ar" 
        ? "الرجاء التأكد من تشغيل Gloryna Print Agent"
        : "Please make sure Gloryna Print Agent is running");
      return;
    }

    if (!selectedPrinter) {
      alert(lng === "ar" ? "الرجاء اختيار طابعة" : "Please select a printer");
      return;
    }

    // Prepare labels for printing
    const labels: LabelPrintOptions[] = printItems.flatMap(item =>
      Array(item.PrintCount).fill({
        title: item.ItemName,
        barcodeValue: item.Barcode || String(item.ItemID),
        barcodeSymbology,
        size: labelSize,
        printerName: selectedPrinter,
      })
    );

    // Print batch
    const result = await printLabelBatch(labels);

    if (result.success === result.total) {
      alert(lng === "ar" 
        ? `✅ تم طباعة ${result.success} ليبل بنجاح!`
        : `✅ Successfully printed ${result.success} labels!`);
      onClose();
    } else if (result.success > 0) {
      alert(lng === "ar"
        ? `⚠️ تم طباعة ${result.success} من ${result.total} ليبل. فشل ${result.failed} ليبل.`
        : `⚠️ Printed ${result.success} of ${result.total} labels. ${result.failed} failed.`);
    } else {
      alert(lng === "ar"
        ? `❌ فشلت جميع عمليات الطباعة`
        : `❌ All print jobs failed`);
    }
  };

  const handleTestPrint = async () => {
    const success = await testPrint();
    if (success) {
      alert(lng === "ar" ? "✅ تم إرسال ليبل الاختبار!" : "✅ Test label sent!");
    } else {
      alert(lng === "ar" ? "❌ فشل الاختبار" : "❌ Test failed");
    }
  };

  const totalLabels = printItems.reduce((sum, item) => sum + item.PrintCount, 0);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      dir={lng === "ar" ? "rtl" : "ltr"}
    >
      <DialogTitle>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Printer size={24} />
            {lng === "ar" ? "طباعة الباركود" : "Barcode Printing"}
          </div>
          {isConnected && (
            <Chip 
              icon={<Check size={16} />}
              label={lng === "ar" ? "متصل" : "Connected"}
              color="success"
              size="small"
            />
          )}
        </div>
      </DialogTitle>

      <DialogContent>
        <div className="space-y-4 pt-4">
          {/* Connection Status */}
          <Alert 
            severity={isConnected ? "success" : "warning"}
            icon={isConnected ? <Check size={20} /> : <AlertCircle size={20} />}
            action={
              !isConnected && (
                <Button 
                  color="inherit" 
                  size="small" 
                  onClick={checkConnection}
                >
                  {lng === "ar" ? "إعادة المحاولة" : "Retry"}
                </Button>
              )
            }
          >
            {isConnected
              ? (lng === "ar" 
                  ? `متصل بـ Gloryna Print Agent - ${printers.length} طابعة متاحة`
                  : `Connected to Gloryna Print Agent - ${printers.length} printer(s) available`)
              : (lng === "ar" 
                  ? "غير متصل - تأكد من تشغيل Gloryna Print Agent على المنفذ 3920"
                  : "Not connected - Make sure Gloryna Print Agent is running on port 3920")}
          </Alert>

          {error && (
            <Alert severity="error">{error}</Alert>
          )}

          {/* Settings */}
          {isConnected && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Printer Selection */}
              <FormControl fullWidth>
                <InputLabel>{lng === "ar" ? "الطابعة" : "Printer"}</InputLabel>
                <Select
                  value={selectedPrinter}
                  onChange={(e) => setSelectedPrinter(e.target.value)}
                  label={lng === "ar" ? "الطابعة" : "Printer"}
                >
                  {printers.map((printer) => (
                    <MenuItem key={printer.name} value={printer.name}>
                      <div className="flex items-center gap-2">
                        {printer.icon && <span>{printer.icon}</span>}
                        <div>
                          <div>{printer.displayName || printer.name}</div>
                          {printer.description && (
                            <div className="text-xs text-gray-500">{printer.description}</div>
                          )}
                        </div>
                      </div>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {/* Label Size */}
              <FormControl fullWidth>
                <InputLabel>{lng === "ar" ? "حجم الليبل" : "Label Size"}</InputLabel>
                <Select
                  value={labelSize}
                  onChange={(e) => setLabelSize(e.target.value)}
                  label={lng === "ar" ? "حجم الليبل" : "Label Size"}
                >
                  <MenuItem value="60x40mm">60×40mm</MenuItem>
                  <MenuItem value="50x25mm">50×25mm</MenuItem>
                  <MenuItem value="45x30mm">45×30mm</MenuItem>
                  <MenuItem value="100x150mm">100×150mm</MenuItem>
                  <MenuItem value="100x100mm">100×100mm</MenuItem>
                </Select>
              </FormControl>

              {/* Barcode Type */}
              <FormControl fullWidth>
                <InputLabel>{lng === "ar" ? "نوع الباركود" : "Barcode Type"}</InputLabel>
                <Select
                  value={barcodeSymbology}
                  onChange={(e) => setBarcodeSymbology(e.target.value as any)}
                  label={lng === "ar" ? "نوع الباركود" : "Barcode Type"}
                >
                  <MenuItem value="code128">Code 128</MenuItem>
                  <MenuItem value="code39">Code 39</MenuItem>
                </Select>
              </FormControl>
            </div>
          )}

          {/* Items List */}
          {printItems.length > 0 && (
            <div className="mt-6">
              <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <Package size={20} />
                {lng === "ar" ? "المواد المختارة" : "Selected Items"}
              </h3>
              
              <div className="bg-gray-50 rounded-lg p-4 space-y-2 max-h-60 overflow-y-auto">
                {printItems.map((item) => (
                  <div
                    key={item.ItemID}
                    className="bg-white p-3 rounded-lg flex items-center justify-between"
                  >
                    <div className="flex-1">
                      <div className="font-medium">{item.ItemName}</div>
                      <div className="text-sm text-gray-500">
                        {lng === "ar" ? "الباركود:" : "Barcode:"} {item.Barcode || item.ItemID}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <IconButton
                        size="small"
                        onClick={() => handlePrintCountChange(item.ItemID, -1)}
                        disabled={item.PrintCount <= 1}
                      >
                        <Minus size={16} />
                      </IconButton>
                      
                      <TextField
                        type="number"
                        value={item.PrintCount}
                        size="small"
                        inputProps={{ 
                          min: 1,
                          style: { 
                            textAlign: 'center',
                            width: '50px',
                            fontWeight: 'bold'
                          }
                        }}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          if (!isNaN(val) && val >= 1) {
                            setPrintItems(prev =>
                              prev.map(i =>
                                i.ItemID === item.ItemID ? { ...i, PrintCount: val } : i
                              )
                            );
                          }
                        }}
                      />
                      
                      <IconButton
                        size="small"
                        onClick={() => handlePrintCountChange(item.ItemID, 1)}
                      >
                        <Plus size={16} />
                      </IconButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Summary */}
          {printItems.length > 0 && (
            <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg p-4 text-white">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-blue-100 text-sm">
                    {lng === "ar" ? "عدد المواد" : "Items Count"}
                  </p>
                  <p className="text-2xl font-bold">{printItems.length}</p>
                </div>
                <div>
                  <p className="text-blue-100 text-sm">
                    {lng === "ar" ? "إجمالي الليبلات" : "Total Labels"}
                  </p>
                  <p className="text-2xl font-bold">{totalLabels}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit">
          {lng === "ar" ? "إلغاء" : "Cancel"}
        </Button>
        
        {isConnected && (
          <>
            <Button
              onClick={handleTestPrint}
              variant="outlined"
              color="warning"
              disabled={loading || !selectedPrinter}
            >
              {lng === "ar" ? "🧪 اختبار" : "🧪 Test"}
            </Button>
            
            <Button
              onClick={handlePrint}
              variant="contained"
              color="primary"
              disabled={loading || !selectedPrinter || printItems.length === 0}
              startIcon={loading ? <CircularProgress size={20} /> : <Printer size={20} />}
            >
              {loading 
                ? (lng === "ar" ? "جاري الطباعة..." : "Printing...")
                : (lng === "ar" ? "طباعة" : "Print")}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default BarcodePrintDialog;
