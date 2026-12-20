"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import {
  inputBox,
  pageHeading,
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { cn } from "@/shared/utils/cn";
import { ListPages, splitPage } from "../shared/list-pages";
import {
  deactivateCode,
  fetchCodes,
  fetchSession,
  loginUrl,
  type ApiFailure,
  type CodeFilter,
  type DiscountCode,
} from "./discount-code-client";
import {
  formatDate,
  formatDiscount,
  formatMaxUses,
  formatMinOrder,
  formatScope,
  formatValidTo,
} from "./discount-code-format";
import { texts } from "./discount-code-texts";
import { DeactivateCodeDialog } from "./deactivate-code-dialog";
import { takeFlash } from "./flash-message";
import { MessageBox, type Message } from "./message-box";

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "forbidden" }
  | { status: "ready"; codes: DiscountCode[]; hasNext: boolean };

type DialogState = {
  code: DiscountCode;
  open: boolean;
  submitting: boolean;
  error: string | null;
};

const LIST_PATH = "/marketing/codes";

export function CodeListScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<CodeFilter>("all");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [message, setMessage] = useState<Message | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const focusTable = useRef(false);
  const rowButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterClose = useRef<"row" | "message">("row");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, list] = await Promise.all([
        fetchSession(),
        fetchCodes(filter, page),
      ]);
      if (cancelled) return;
      const failure = !session.ok
        ? session.error
        : !list.ok
          ? list.error
          : null;
      if (failure?.kind === "unauthorized") {
        router.push(loginUrl(LIST_PATH));
        return;
      }
      if (failure?.kind === "forbidden") {
        setState({ status: "forbidden" });
        setMessage({ kind: "error", text: texts.forbidden });
        return;
      }
      if (failure || !list.ok) {
        setState({ status: "error" });
        setMessage({ kind: "error", text: texts.unavailable });
        return;
      }
      const { rows, hasNext } = splitPage(list.data);
      setState({ status: "ready", codes: rows, hasNext });
      const flash = takeFlash();
      if (flash) setMessage({ kind: "success", text: flash });
    })();
    return () => {
      cancelled = true;
    };
  }, [filter, page, reloadKey, router]);

  // After "Previous" or "Next", the focus moves to the new page's table (docs/ui-spec.md section 7).
  useEffect(() => {
    if (state.status === "ready" && focusTable.current) {
      focusTable.current = false;
      tableRef.current?.focus();
    }
  }, [state]);

  function reload(nextFilter: CodeFilter) {
    setMessage(null);
    setState({ status: "loading" });
    if (nextFilter === filter && page === 1) setReloadKey((key) => key + 1);
    else {
      setFilter(nextFilter);
      setPage(1);
    }
  }

  function retry() {
    setMessage(null);
    setState({ status: "loading" });
    setReloadKey((key) => key + 1);
  }

  function changePage(nextPage: number) {
    setMessage(null);
    setState({ status: "loading" });
    focusTable.current = true;
    setPage(nextPage);
  }

  function openDialog(code: DiscountCode) {
    focusAfterClose.current = "row";
    setDialog({ code, open: true, submitting: false, error: null });
  }

  function cancelDialog() {
    if (dialog?.submitting) return;
    focusAfterClose.current = "row";
    setDialog((current) => (current ? { ...current, open: false } : current));
  }

  async function confirmDeactivate() {
    if (!dialog || dialog.submitting) return;
    const { code } = dialog;
    setDialog({ ...dialog, submitting: true, error: null });
    const result = await deactivateCode(code.id);

    if (result.ok) {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              codes: current.codes.map((row) =>
                row.id === code.id ? result.data : row,
              ),
            }
          : current,
      );
      setMessage({ kind: "success", text: texts.deactivated(code.code) });
      focusAfterClose.current = "message";
      setDialog({ code, open: false, submitting: false, error: null });
      return;
    }
    if (result.error.kind === "unauthorized") {
      router.push(loginUrl(LIST_PATH));
      return;
    }
    setDialog({
      code,
      open: true,
      submitting: false,
      error: dialogErrorText(result.error),
    });
  }

  const forbidden = state.status === "forbidden";

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[960px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
        <h1 className={pageHeading}>Discount codes</h1>
        {forbidden ? null : (
          <Link
            className={cn(primaryButton, "inline-flex items-center")}
            href="/marketing/codes/new"
          >
            New code
          </Link>
        )}
      </div>

      <MessageBox message={message} ref={messageRef}>
        {state.status === "error" ? (
          <Button className={secondaryButton} onClick={retry} type="button">
            Try again
          </Button>
        ) : null}
      </MessageBox>

      {forbidden ? null : (
        <div className="flex items-center gap-[var(--space-2)]">
          <label className="font-medium" htmlFor="code-filter">
            Show
          </label>
          <select
            className={cn(inputBox, "w-auto")}
            id="code-filter"
            onChange={(event) => reload(event.target.value as CodeFilter)}
            value={filter}
          >
            <option value="all">All codes</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      )}

      {state.status === "loading" ? <p>{texts.loading}</p> : null}

      {state.status === "ready" && state.codes.length === 0 ? (
        <p>{filter === "all" ? texts.empty : texts.emptyFiltered}</p>
      ) : null}

      {state.status === "ready" && state.codes.length > 0 ? (
        <Table
          className="text-[length:var(--font-size-body)] outline-none"
          ref={tableRef}
          tabIndex={-1}
        >
          <TableHeader>
            <TableRow className="border-[var(--color-border)] hover:bg-transparent">
              {[
                "Code",
                "Discount",
                "Min. order",
                "Valid from",
                "Valid to",
                "Max uses",
                "Scope",
                "Status",
                "Action",
              ].map((title) => (
                <TableHead
                  className="px-[var(--space-2)] font-semibold text-[var(--color-text)]"
                  key={title}
                  scope="col"
                >
                  {title}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.codes.map((code) => (
              <TableRow
                className="border-[var(--color-border)] hover:bg-[var(--color-surface)]"
                key={code.id}
              >
                <TableCell className="px-[var(--space-2)] font-mono font-semibold">
                  {code.code}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatDiscount(code)}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatMinOrder(code)}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatDate(code.validFrom)}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatValidTo(code.validTo)}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  {formatMaxUses(code.maxUses)}
                </TableCell>
                <TableCell
                  className="px-[var(--space-2)]"
                  title={
                    [...code.productIds, ...code.categoryIds].join(", ") ||
                    undefined
                  }
                >
                  {formatScope(code)}
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  <StatusBadge active={code.active} />
                </TableCell>
                <TableCell className="px-[var(--space-2)]">
                  <div className="flex flex-wrap gap-2">
                    <Link
                      className={cn(
                        secondaryButton,
                        "min-h-9 py-[var(--space-1)]",
                      )}
                      href={
                        "/marketing/codes/" +
                        encodeURIComponent(code.id) +
                        "/edit"
                      }
                      aria-label={"Edit " + code.code}
                    >
                      Edit
                    </Link>
                    {code.active ? (
                      <Button
                        aria-label={`Deactivate ${code.code}`}
                        className={cn(
                          secondaryButton,
                          "min-h-9 py-[var(--space-1)]",
                        )}
                        onClick={() => openDialog(code)}
                        ref={(element: HTMLButtonElement | null) => {
                          if (element) rowButtons.current.set(code.id, element);
                          else rowButtons.current.delete(code.id);
                        }}
                        type="button"
                      >
                        Deactivate
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}

      {state.status === "ready" ? (
        <ListPages hasNext={state.hasNext} onChange={changePage} page={page} />
      ) : null}

      <DeactivateCodeDialog
        code={dialog?.code.code ?? null}
        error={dialog?.error ?? null}
        finalFocus={() =>
          focusAfterClose.current === "message"
            ? messageRef.current
            : dialog
              ? (rowButtons.current.get(dialog.code.id) ?? null)
              : null
        }
        onCancel={cancelDialog}
        onConfirm={confirmDeactivate}
        open={dialog?.open ?? false}
        submitting={dialog?.submitting ?? false}
      />
    </section>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge
      className={cn(
        "h-auto rounded-[var(--radius)] px-[var(--space-2)] py-[2px] text-sm font-semibold text-[var(--color-primary-contrast)]",
        active ? "bg-[var(--color-success)]" : "bg-[var(--color-muted)]",
      )}
    >
      {active ? "Active" : "Inactive"}
    </Badge>
  );
}

function dialogErrorText(error: ApiFailure) {
  if (error.kind === "forbidden") return texts.forbidden;
  if (error.kind === "not_found") return texts.codeGone;
  return texts.unavailable;
}
