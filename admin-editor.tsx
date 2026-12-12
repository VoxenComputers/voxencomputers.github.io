import React, { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { rupees, shortDate } from "./commerce";
import type {
  Coupon,
  Customer,
  Data,
  Order,
  Product,
  Save,
  Selection,
} from "./admin-types";

export function Pill({ value }: { value: string }) {
  const tone = /^(Active|Paid|Delivered|Registered)$/.test(value)
    ? "green"
    : /^(Enquiry|Packed|Unpaid|Out of stock|Scheduled)$/.test(value)
      ? "amber"
      : /^(Confirmed|Shipped|New)$/.test(value)
        ? "blue"
        : "muted";
  return (
    <span className={"pill " + tone}>
      <i aria-hidden="true" />
      {value}
    </span>
  );
}

const formValues = (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};
type EditorProps = { save: Save; busy: boolean; error: string };

export function Editor({
  selection,
  data,
  close,
  ...props
}: EditorProps & {
  selection: Selection;
  data: Data;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const title =
    selection.type === "product"
      ? selection.value.id
        ? "Edit product"
        : "Add product"
      : selection.type === "coupon"
        ? selection.value.id
          ? "Edit discount"
          : "Create discount"
        : selection.type === "order"
          ? selection.value.number
          : "Customer details";
  return (
    <dialog
      ref={dialog}
      className="admin-editor"
      aria-labelledby="admin-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!props.busy) close();
      }}
    >
      <div className="editor-heading">
        <h2 id="admin-editor-title">{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close editor"
          disabled={props.busy}
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {selection.type === "product" && (
        <ProductEditor value={selection.value} data={data} {...props} />
      )}
      {selection.type === "order" && (
        <OrderEditor value={selection.value} data={data} {...props} />
      )}
      {selection.type === "customer" && (
        <CustomerEditor value={selection.value} {...props} />
      )}
      {selection.type === "coupon" && (
        <CouponEditor value={selection.value} {...props} />
      )}
    </dialog>
  );
}

function Footer({
  busy,
  error,
  label,
  children,
  note,
}: {
  busy: boolean;
  error: string;
  label: string;
  children?: React.ReactNode;
  note?: string;
}) {
  return (
    <div className="editor-footer">
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {note && <p>{note}</p>}
      <div>
        {children}
        <button className="admin-primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : label}
        </button>
      </div>
    </div>
  );
}

function ProductEditor({
  value,
  data,
  save,
  busy,
  error,
}: EditorProps & { value: Product; data: Data }) {
  const [type, setType] = useState(value.type);
  const [kind, setKind] = useState(value.kind);
  const [fields, setFields] = useState(() =>
    value.fields.map(([label, detail]) => ({
      id: crypto.randomUUID(),
      label,
      detail,
    })),
  );
  const [image, setImage] = useState(value.image);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const storefront = type === "Storefront";
  function submit(event: React.FormEvent<HTMLFormElement>) {
    const input = formValues(event);
    void save("products", {
      ...input,
      id: value.id,
      archived: value.archived,
      type,
      kind,
      image,
      price: Number(input.price),
      originalPrice: input.originalPrice ? Number(input.originalPrice) : null,
      stock: input.stock === "" ? null : Number(input.stock),
      fields: fields.map(({ label, detail }) => [label, detail]),
    });
  }
  const preview = /^(?:https:\/\/|\/[^/])/.test(image)
    ? image
    : value.thumbnail;
  return (
    <form className="editor-form" onSubmit={submit}>
      <div className="editor-content">
        <section className="editor-group">
          <h3>Product information</h3>
          <label>
            Product name
            <input
              name="name"
              maxLength={400}
              required
              defaultValue={value.name}
            />
          </label>
          {storefront && (
            <label>
              Product page title
              <input name="title" maxLength={180} defaultValue={value.title} />
            </label>
          )}
          <div className="editor-grid">
            <label>
              Product type
              <select
                value={type}
                disabled={Boolean(value.id)}
                onChange={(event) => {
                  const choice = event.target.value as Product["type"];
                  setType(choice);
                  setKind(
                    choice === "Storefront"
                      ? data.shopKinds[0]
                      : data.partKinds[0],
                  );
                }}
              >
                <option>Storefront</option>
                <option>PC component</option>
              </select>
            </label>
            <label>
              Category
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value)}
              >
                {(storefront ? data.shopKinds : data.partKinds).map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Brand
              <input
                name="brand"
                defaultValue={value.brand}
                required
                maxLength={80}
              />
            </label>
            <label>
              Condition
              <select name="condition" defaultValue={value.condition}>
                <option value="">Unspecified</option>
                {[
                  "New",
                  "Leased",
                  "Refurbished",
                  "Used",
                  "Renewed",
                  "Confirm with Voxen",
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Description
            <textarea
              name="description"
              defaultValue={value.description}
              rows={4}
              maxLength={4000}
            />
          </label>
        </section>
        <section className="editor-group">
          <h3>Pricing & stock</h3>
          <div className="editor-grid">
            <label>
              Selling price (₹)
              <input
                name="price"
                type="number"
                step="0.01"
                min="1"
                max="100000000"
                required
                defaultValue={value.price || ""}
              />
            </label>
            <label>
              Reference price (₹)
              <input
                name="originalPrice"
                type="number"
                step="0.01"
                min="1"
                max="100000000"
                defaultValue={value.originalPrice ?? ""}
              />
            </label>
            <label>
              Stock quantity
              <input
                name="stock"
                type="number"
                min="0"
                max="1000000"
                required={storefront}
                defaultValue={value.stock ?? ""}
                placeholder={storefront ? undefined : "Untracked"}
              />
            </label>
            {storefront && (
              <label>
                Price configuration note
                <input
                  name="priceVariant"
                  defaultValue={value.priceVariant ?? ""}
                  maxLength={120}
                />
              </label>
            )}
          </div>
        </section>
        <section className="editor-group">
          <h3>Specifications</h3>
          <label>
            Short specifications
            <input
              name="specs"
              maxLength={800}
              defaultValue={value.specs}
              placeholder="Shown on the product tile or component card"
            />
          </label>
          {storefront && (
            <>
              <div className="spec-editor-labels" aria-hidden="true">
                <span>Label</span>
                <span>Value</span>
              </div>
              {fields.map((field, index) => (
                <div className="spec-editor-row" key={field.id}>
                  <input
                    aria-label={"Specification label " + (index + 1)}
                    value={field.label}
                    maxLength={56}
                    onChange={(event) =>
                      setFields((current) =>
                        current.map((row) =>
                          row.id === field.id
                            ? { ...row, label: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                  <input
                    aria-label={"Specification value " + (index + 1)}
                    value={field.detail}
                    maxLength={300}
                    onChange={(event) =>
                      setFields((current) =>
                        current.map((row) =>
                          row.id === field.id
                            ? { ...row, detail: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={"Remove specification " + (index + 1)}
                    onClick={() =>
                      setFields(fields.filter((row) => row.id !== field.id))
                    }
                  >
                    <X size={17} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="admin-button"
                disabled={fields.length >= 36}
                onClick={() =>
                  setFields([
                    ...fields,
                    { id: crypto.randomUUID(), label: "", detail: "" },
                  ])
                }
              >
                <Plus size={16} /> Add specification
              </button>
            </>
          )}
        </section>
        <section className="editor-group">
          <h3>Product image</h3>
          {preview && (
            <img
              className="editor-picture"
              src={preview}
              alt="Product preview"
            />
          )}
          <label>
            Primary image URL
            <input
              value={image}
              onChange={(event) => setImage(event.target.value)}
              maxLength={2000}
              placeholder="https://… or /photos/…"
            />
          </label>
        </section>
      </div>
      <Footer
        busy={busy}
        error={error}
        label="Save product"
        note={
          confirmArchive
            ? "Archive this product and remove it from the storefront?"
            : undefined
        }
      >
        {value.id && (
          <button
            type="button"
            className="admin-button"
            disabled={busy}
            onClick={() => {
              if (value.archived || confirmArchive)
                void save("archive", {
                  id: value.id,
                  archived: !value.archived,
                });
              else setConfirmArchive(true);
            }}
          >
            {value.archived
              ? "Restore product"
              : confirmArchive
                ? "Confirm archive"
                : "Archive"}
          </button>
        )}
      </Footer>
    </form>
  );
}

function CouponEditor({
  value,
  save,
  busy,
  error,
}: EditorProps & { value: Coupon }) {
  const [type, setType] = useState(value.type);
  return (
    <form
      className="editor-form"
      onSubmit={(event) => {
        const input = formValues(event);
        void save("discounts", {
          ...input,
          id: value.id,
          type,
          value: Number(input.value),
          min: Number(input.min),
          limit: input.limit ? Number(input.limit) : null,
          active: input.active === "on",
        });
      }}
    >
      <div className="editor-content">
        <section className="editor-group">
          <h3>Discount code</h3>
          <label>
            Coupon code
            <input
              name="code"
              defaultValue={value.code}
              required
              minLength={2}
              maxLength={32}
              placeholder="WELCOME10"
            />
          </label>
          <div className="editor-grid">
            <label>
              Discount type
              <select
                value={type}
                onChange={(event) =>
                  setType(event.target.value as Coupon["type"])
                }
              >
                <option>Percent</option>
                <option>Fixed</option>
              </select>
            </label>
            <label>
              {type === "Percent" ? "Percentage (%)" : "Amount (₹)"}
              <input
                name="value"
                type="number"
                min="0.01"
                max={type === "Percent" ? 100 : 10000000}
                step="0.01"
                required
                defaultValue={value.value || ""}
              />
            </label>
            <label>
              Minimum subtotal (₹)
              <input
                name="min"
                type="number"
                min="0"
                step="0.01"
                defaultValue={value.min}
              />
            </label>
            <label>
              Redemption limit
              <input
                name="limit"
                type="number"
                min="1"
                defaultValue={value.limit ?? ""}
                placeholder="Unlimited"
              />
            </label>
            <label>
              Start date
              <input name="starts" type="date" defaultValue={value.starts} />
            </label>
            <label>
              End date
              <input name="ends" type="date" defaultValue={value.ends} />
            </label>
          </div>
          <label className="admin-checkbox">
            <input
              type="checkbox"
              name="active"
              defaultChecked={value.active}
            />{" "}
            Allow customers to use this code
          </label>
        </section>
      </div>
      <Footer busy={busy} error={error} label="Save discount" />
    </form>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="admin-data-grid">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function OrderEditor({
  value,
  data,
  save,
  busy,
  error,
}: EditorProps & { value: Order; data: Data }) {
  const { source, customer } = value;
  return (
    <form
      className="editor-form"
      onSubmit={(event) => {
        void save("order", { ...formValues(event), id: value.id });
      }}
    >
      <div className="editor-content">
        <section className="editor-group">
          <div className="editor-group-heading">
            <h3>Order details</h3>
            <Pill value={value.status} />
          </div>
          <Facts
            rows={[
              ["Placed", shortDate(value.createdAt)],
              ["Channel", source.channel],
              ["Source", source.source],
              ["Campaign", source.campaign],
              ["Medium", source.medium],
              ["Referrer", source.referrer],
            ]}
          />
          <ul className="admin-order-items">
            {value.items.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>
                    {item.qty} × {item.name}
                  </strong>
                  {item.specs && <small>{item.specs}</small>}
                </span>
                <span>{rupees(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>
          <dl className="admin-order-total">
            <div>
              <dt>Subtotal</dt>
              <dd>{rupees(value.subtotal)}</dd>
            </div>
            {value.discount > 0 && (
              <div>
                <dt>Discount {value.code}</dt>
                <dd>−{rupees(value.discount)}</dd>
              </div>
            )}
            <div>
              <dt>Estimated total</dt>
              <dd>{rupees(value.total)}</dd>
            </div>
          </dl>
        </section>
        <section className="editor-group">
          <h3>Customer & delivery</h3>
          <Facts
            rows={[
              ["Name", customer.name],
              ["Account", value.accountId ? "Registered" : "Guest"],
              ["Email", customer.email],
              ["Phone", customer.phone],
              ["City & PIN", customer.city + " · " + customer.pin],
              ["Address", customer.address],
            ]}
          />
          {value.notes && <p className="quoted-note">{value.notes}</p>}
        </section>
        <section className="editor-group">
          <h3>Fulfillment</h3>
          <div className="editor-grid">
            <label>
              Order status
              <select name="status" defaultValue={value.status}>
                {[value.status, ...data.statuses[value.status]].map(
                  (status) => (
                    <option key={status}>{status}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Payment status
              <select name="payment" defaultValue={value.payment}>
                {["Unpaid", "Paid", "Refunded"].map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Tracking number
            <input
              name="tracking"
              maxLength={140}
              defaultValue={value.tracking}
            />
          </label>
          <label>
            Internal note
            <textarea
              name="adminNote"
              rows={3}
              maxLength={2000}
              defaultValue={value.adminNote}
            />
          </label>
          <ul className="order-timeline">
            {value.history.map((entry) => (
              <li key={entry.at + entry.status}>
                <span>{entry.status}</span>
                <time dateTime={entry.at}>{shortDate(entry.at)}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Footer busy={busy} error={error} label="Update order" />
    </form>
  );
}

function CustomerEditor({
  value,
  save,
  busy,
  error,
}: EditorProps & { value: Customer }) {
  const delivery = value.orders[0]?.customer;
  return (
    <form
      className="editor-form"
      onSubmit={(event) => {
        void save("customer", {
          ...formValues(event),
          email: value.account?.id || value.email,
        });
      }}
    >
      <div className="editor-content">
        <section className="editor-group">
          <div className="editor-group-heading">
            <h3>{value.name}</h3>
            <Pill value={value.account ? "Registered" : "Guest"} />
          </div>
          <Facts
            rows={[
              ["Email", value.email],
              ["Phone", value.phone],
              ["Account created", shortDate(value.account?.createdAt || "")],
              ["Last sign-in", shortDate(value.account?.lastLoginAt || "")],
              [
                "Latest delivery location",
                delivery ? delivery.city + " · " + delivery.pin : "",
              ],
            ]}
          />
        </section>
        <section className="editor-group">
          <h3>Order history</h3>
          {value.orders.length ? (
            <ul className="admin-order-items">
              {value.orders.map((order) => (
                <li key={order.id}>
                  <span>
                    {order.number}
                    <small>
                      {shortDate(order.createdAt)} · {order.status}
                    </small>
                  </span>
                  <strong>{rupees(order.total)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>No order history.</p>
          )}
          <label>
            Internal note
            <textarea
              rows={4}
              name="note"
              maxLength={2000}
              defaultValue={value.note}
            />
          </label>
        </section>
      </div>
      <Footer busy={busy} error={error} label="Save note" />
    </form>
  );
}
