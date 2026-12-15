"use client";

import { useState } from "react";

import { request } from "@/lib/api";
import { QrPreviewDialog } from "@/features/qr-studio/components/qr-preview-dialog";
import type { TableRow } from "../types";
import { ResourceDialog, type DialogSpec } from "./resource-dialog";
import { TableSetup } from "./table-setup";
import { allTables, TableDirectory } from "./table-directory";

type TablePanelProps = {
  canShowQr: boolean;
  tables: TableRow[];
  branch: string;
  branchName?: string;
  restaurantName?: string;
  capacity?: { used: number; limit: number };
  busy: boolean;
  loading: boolean;
  error: string;
  create: (label: string) => Promise<TableRow>;
  refresh: () => void;
};

export function TablePanel({
  canShowQr,
  tables,
  branch,
  branchName,
  restaurantName,
  capacity,
  busy,
  loading,
  error,
  create,
  refresh,
}: TablePanelProps) {
  const [filters, setFilters] = useState(allTables);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [qr, setQr] = useState<{ table?: TableRow } | null>(null);

  function edit(table: TableRow) {
    setDialog({
      title: "Rename table",

      description: "Renaming this table preserves its existing QR code and all customer feedback.",

      submitLabel: "Save changes",

      fields: (
        <label>
          Table label
          <input
            name="name"
            defaultValue={table.label}
            maxLength={120}
            autoComplete="off"
            required
          />
        </label>
      ),

      submit: async (data) => {
        const name = String(data.get("name") || "").trim();

        if (!name) {
          throw new Error("Table label cannot be empty.");
        }

        await request(`/manage/tables/${table.id}`, undefined, "PATCH", { name });

        refresh();
      },
    });
  }

  function confirm(table: TableRow, rotate: boolean) {
    setDialog({
      title: rotate
        ? `Regenerate QR for ${table.label}?`
        : `${table.active ? "Disable" : "Enable"} ${table.label}?`,

      description: rotate
        ? "The existing printed QR code will stop working immediately. Download and replace every old copy. Historical feedback will be preserved."
        : table.active
          ? "Guests will lose access to this table’s menu and feedback links. Existing orders and feedback will be retained."
          : "Guests can use this table’s existing menu and feedback links again.",

      destructive: rotate || !!table.active,

      submitLabel: rotate ? "Regenerate QR" : table.active ? "Disable table" : "Enable table",

      submit: async () => {
        if (rotate) {
          await request(`/manage/tables/${table.id}/rotate-qr`, undefined, "POST");
        } else {
          await request(`/manage/tables/${table.id}`, undefined, "PATCH", {
            active: !table.active,
          });
        }

        refresh();
      },
    });
  }

  return (
    <div className="table-workspace">
      <TableDirectory
        setup={
          <TableSetup
            branchName={branchName}
            restaurantName={restaurantName}
            tables={tables}
            capacity={capacity}
            busy={busy}
            create={async (label) => {
              const table = await create(label);
              setFilters(allTables);
              return table;
            }}
            openQr={canShowQr ? (table) => setQr({ table }) : undefined}
            refresh={refresh}
          />
        }
        branch={branch}
        branchName={branchName}
        tables={tables}
        busy={busy}
        loading={loading}
        error={error}
        filters={filters}
        onFilter={setFilters}
        onRetry={refresh}
        onSheet={canShowQr ? () => setQr({}) : undefined}
        onQr={canShowQr ? (table) => setQr({ table }) : undefined}
        onRename={edit}
        onToggle={(table) => confirm(table, false)}
        onRotate={(table) => confirm(table, true)}
      />
      {canShowQr && qr && (
        <QrPreviewDialog table={qr.table} branch={branch} close={() => setQr(null)} />
      )}
      {dialog && <ResourceDialog spec={dialog} close={() => setDialog(null)} />}
    </div>
  );
}
