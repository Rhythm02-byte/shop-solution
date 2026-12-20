"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  focusRing,
  inputBox,
  pageHeading,
  pageText,
  primaryButton,
  secondaryButton,
} from "../shared/token-classes";
import { cn } from "@/shared/utils/cn";
import {
  createCode,
  updateCode,
  fetchCode,
  fetchSession,
  loginUrl,
  type DiscountCode,
} from "./discount-code-client";
import {
  firstErrorField,
  initialValues,
  codeFormValues,
  toUpdateCodeBody,
  mapApiFieldErrors,
  todayUtc,
  toCreateCodeBody,
  validateCodeForm,
  type CodeFormValues,
  type FieldErrors,
  type FieldName,
} from "./discount-code-form-values";
import { texts } from "./discount-code-texts";
import { setFlash } from "./flash-message";
import { MessageBox, type Message } from "./message-box";

const NEW_PATH = "/marketing/codes/new";
const LIST_PATH = "/marketing/codes";

const typeOptions: { value: DiscountCode["type"]; label: string }[] = [
  { value: "percent", label: "Percent" },
  { value: "fixed", label: "Fixed amount" },
  { value: "free_shipping", label: "Free shipping" },
];

function fieldId(field: FieldName) {
  return `code-form-${field}`;
}

export function EditCodeScreen({ id }: { id: string }) {
  const router = useRouter();
  const [code, setCode] = useState<DiscountCode | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchCode(id).then((result) => {
      if (cancelled) return;
      if (result.ok) setCode(result.data);
      else if (result.error.kind === "unauthorized")
        router.push(
          loginUrl(LIST_PATH + "/" + encodeURIComponent(id) + "/edit"),
        );
      else
        setMessage(
          result.error.kind === "forbidden"
            ? texts.forbidden
            : result.error.kind === "not_found"
              ? texts.codeGone
              : texts.unavailable,
        );
    });
    return () => {
      cancelled = true;
    };
  }, [id, router]);
  if (code) return <NewCodeScreen key={id} code={code} />;
  return (
    <section className="p-6">
      <h1 className={pageHeading}>Edit discount code</h1>
      {message ? (
        <MessageBox message={{ kind: "error", text: message }} />
      ) : (
        <p role="status">Loading code ...</p>
      )}
    </section>
  );
}

export function NewCodeScreen({ code }: { code?: DiscountCode } = {}) {
  const router = useRouter();
  const path = code
    ? LIST_PATH + "/" + encodeURIComponent(code.id) + "/edit"
    : NEW_PATH;
  const [values, setValues] = useState<CodeFormValues>(() =>
    code ? codeFormValues(code) : initialValues,
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<Message | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSession().then((session) => {
      if (cancelled || session.ok) return;
      if (session.error.kind === "unauthorized") router.push(loginUrl(path));
      else if (session.error.kind === "forbidden") {
        setForbidden(true);
        setMessage({ kind: "error", text: texts.forbidden });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [router, path]);

  function update<K extends FieldName>(field: K, value: CodeFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function focusField(field: FieldName) {
    const form = formRef.current;
    if (!form) return;
    const target =
      field === "type"
        ? form.querySelector<HTMLInputElement>('input[name="type"]:checked')
        : form.querySelector<HTMLElement>(`#${fieldId(field)}`);
    target?.focus();
  }

  function showErrors(next: FieldErrors) {
    setErrors(next);
    const first = firstErrorField(next);
    // Wait for React to render aria-invalid and the texts before moving the focus.
    if (first) requestAnimationFrame(() => focusField(first));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const today = todayUtc();
    const localErrors = validateCodeForm(values, today);
    if (firstErrorField(localErrors)) {
      setMessage(null);
      showErrors(localErrors);
      return;
    }

    setErrors({});
    setMessage(null);
    setSubmitting(true);
    const body = toCreateCodeBody(values);
    const patch = code && toUpdateCodeBody(values, codeFormValues(code));
    if (patch && Object.keys(patch).length === 0) {
      router.push(LIST_PATH);
      return;
    }
    const result =
      code && patch ? await updateCode(code.id, patch) : await createCode(body);

    if (result.ok) {
      setFlash(
        code
          ? "Code " + result.data.code + " was updated."
          : texts.created(result.data.code),
      );
      router.push(LIST_PATH);
      return; // the button stays on "Creating …" until the list appears
    }

    setSubmitting(false);
    const error = result.error;
    if (error.kind === "unauthorized") {
      router.push(loginUrl(path));
    } else if (
      error.kind === "conflict" &&
      error.code === "code_already_exists"
    ) {
      showErrors({ code: texts.codeExists });
    } else if (error.kind === "conflict") {
      setMessage({
        kind: "error",
        text:
          error.code === "shared_promotion"
            ? "This code shares a promotion; its discount rules cannot be edited here."
            : "The code changed. Reload and try again.",
      });
    } else if (error.kind === "invalid") {
      setMessage({ kind: "error", text: texts.checkFields });
      showErrors(mapApiFieldErrors(error.fieldErrors, values, today));
    } else if (error.kind === "forbidden") {
      setMessage({ kind: "error", text: texts.forbidden });
    } else {
      setMessage({ kind: "error", text: texts.unavailable });
    }
  }

  const valueLabel =
    values.type === "percent" ? "Discount (%)" : "Discount amount";

  return (
    <section
      className={cn(
        pageText,
        "mx-auto flex w-full max-w-[960px] flex-col gap-[var(--space-3)] p-[var(--space-4)]",
      )}
    >
      <h1 className={pageHeading}>
        {code ? "Edit discount code" : "New discount code"}
      </h1>
      <MessageBox message={message} />

      {forbidden ? null : (
        <form
          className="flex max-w-xl flex-col gap-[var(--space-3)]"
          noValidate
          onSubmit={submit}
          ref={formRef}
        >
          <TextField
            error={errors.code}
            field="code"
            hint="For example SUMMER25: 3 to 32 letters, digits, - or _. Saved in upper case."
            label="Code"
            onChange={(value) => update("code", value)}
            value={values.code}
            autoCapitalize="characters"
          />

          <fieldset className="flex flex-col gap-[var(--space-1)]">
            <legend className="mb-[var(--space-1)] font-medium">Type</legend>
            <div
              className="flex flex-wrap gap-[var(--space-3)]"
              role="presentation"
            >
              {typeOptions.map((option) => (
                <label
                  className="inline-flex items-center gap-[var(--space-2)]"
                  key={option.value}
                >
                  <input
                    checked={values.type === option.value}
                    className={cn(
                      "size-4 accent-[var(--color-primary)] rounded-full",
                      focusRing,
                    )}
                    name="type"
                    onChange={() => {
                      update("type", option.value);
                      setErrors((current) => ({
                        ...current,
                        value: undefined,
                      }));
                    }}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          {values.type === "free_shipping" ? null : (
            <TextField
              error={errors.value}
              field="value"
              inputMode="decimal"
              label={valueLabel}
              onChange={(value) => update("value", value)}
              value={values.value}
            />
          )}

          <TextField
            error={errors.currency}
            field="currency"
            hint="3 letters, such as EUR."
            label="Currency"
            maxLength={3}
            onChange={(value) => update("currency", value)}
            value={values.currency}
            autoCapitalize="characters"
          />

          <div className="grid gap-[var(--space-3)] sm:grid-cols-2 [&_input]:mt-auto">
            <TextField
              error={errors.validFrom}
              field="validFrom"
              hint="Date in UTC. Leave empty to start now."
              label="Valid from"
              onChange={(value) => update("validFrom", value)}
              type="date"
              value={values.validFrom}
            />
            <TextField
              error={errors.validTo}
              field="validTo"
              hint="The last day the code works (UTC). Leave empty for no end date."
              label="Valid to"
              onChange={(value) => update("validTo", value)}
              type="date"
              value={values.validTo}
            />
          </div>

          <div className="grid gap-[var(--space-3)] sm:grid-cols-2 [&_input]:mt-auto">
            <TextField
              error={errors.maxUses}
              field="maxUses"
              hint="Leave empty for unlimited."
              inputMode="numeric"
              label="Max uses"
              onChange={(value) => update("maxUses", value)}
              value={values.maxUses}
            />
            <TextField
              error={errors.maxUsesPerCustomer}
              field="maxUsesPerCustomer"
              hint="Leave empty for unlimited."
              inputMode="numeric"
              label="Max uses per customer"
              onChange={(value) => update("maxUsesPerCustomer", value)}
              value={values.maxUsesPerCustomer}
            />
          </div>

          <TextField
            error={errors.minOrderTotal}
            field="minOrderTotal"
            hint={`Amount in ${values.currency.trim().toUpperCase() || "the currency above"}. Leave empty for none.`}
            inputMode="decimal"
            label="Minimum order total"
            onChange={(value) => update("minOrderTotal", value)}
            value={values.minOrderTotal}
          />

          {/* MAR-21: optional scope. Both empty = the code applies to the whole cart. */}
          <div className="grid gap-[var(--space-3)] sm:grid-cols-2 [&_input]:mt-auto">
            <TextField
              error={errors.productIds}
              field="productIds"
              hint="Comma-separated, such as p-1, p-2. Leave both empty for the whole cart."
              label="Limit to product IDs"
              onChange={(value) => update("productIds", value)}
              value={values.productIds}
            />
            <TextField
              error={errors.categoryIds}
              field="categoryIds"
              hint="Comma-separated, such as cat-kitchen. A product matches by its ID or its category."
              label="Limit to category IDs"
              onChange={(value) => update("categoryIds", value)}
              value={values.categoryIds}
            />
          </div>

          <TextField
            error={errors.campaignId}
            field="campaignId"
            hint="Optional. The campaign receives credit for orders using this code."
            label="Campaign ID"
            onChange={(value) => update("campaignId", value)}
            value={values.campaignId}
          />
          <div className="flex flex-wrap gap-[var(--space-2)] pt-[var(--space-2)]">
            <Button
              className={primaryButton}
              disabled={submitting}
              type="submit"
            >
              {submitting
                ? code
                  ? "Saving..."
                  : "Creating …"
                : code
                  ? "Save changes"
                  : "Create code"}
            </Button>
            <Button
              className={secondaryButton}
              onClick={() => router.push(LIST_PATH)}
              type="button"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

type TextFieldProps = {
  field: FieldName;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  type?: "text" | "date";
  inputMode?: "decimal" | "numeric";
  maxLength?: number;
  autoCapitalize?: string;
};

function TextField({
  field,
  label,
  value,
  onChange,
  error,
  hint,
  type = "text",
  ...rest
}: TextFieldProps) {
  const id = fieldId(field);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-[var(--space-1)]">
      <Label
        className="text-[length:var(--font-size-body)] font-medium"
        htmlFor={id}
      >
        {label}
      </Label>
      {hint ? (
        <p className="text-sm text-[var(--color-muted)]" id={hintId}>
          {hint}
        </p>
      ) : null}
      <Input
        aria-describedby={
          [hint ? hintId : null, error ? errorId : null]
            .filter(Boolean)
            .join(" ") || undefined
        }
        aria-invalid={error ? true : undefined}
        className={inputBox}
        id={id}
        name={field}
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
        {...rest}
      />
      <p
        aria-live="polite"
        className="text-sm text-[var(--color-error)]"
        id={errorId}
      >
        {error ? (
          <>
            <span className="sr-only">Error: </span>
            {error}
          </>
        ) : null}
      </p>
    </div>
  );
}
