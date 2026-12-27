import { useEffect, useState } from "react";
import { ImagePlus, Package, Plus, Save, Trash2 } from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { useToast } from "../components/Toast";
import { authenticatedImageUrl, uploadFile } from "../api";
import type { ProductItem, Role } from "../types";

const newProduct = (): ProductItem => ({
  id: `product-${Date.now()}`,
  name: "",
  description: "",
  imageUrl: "",
  active: true,
});

export function ProductsScreen({
  role,
  products,
  onBack,
  onSave,
}: {
  role: Role;
  products: ProductItem[];
  onBack: () => void;
  onSave?: (items: ProductItem[]) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState(products);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();
  useEffect(() => setDraft(products), [products]);
  const update = (id: string, changes: Partial<ProductItem>) =>
    setDraft((items) =>
      items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    );
  const save = async () => {
    if (!onSave) return;
    const items = draft
      .filter((item) => item.name.trim())
      .map((item) => ({
        ...item,
        name: item.name.trim(),
        active: item.active !== false,
      }));
    setSaving(true);
    try {
      await onSave(items);
      showToast("Product catalog saved.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not save the product catalog.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const upload = async (id: string, file: File | undefined) => {
    if (!file) return;
    try {
      const asset = await uploadFile(file,false,"product");
      update(id, {
        imageUrl: `${(typeof process !== "undefined" && process.env?.NEXT_PUBLIC_API_URL) || "http://localhost:3000"}${asset.url}`,
      });
      showToast("Product image uploaded. Save the catalog to publish it.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not upload the product image.",
        "error",
      );
    }
  };
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState("all");
  const catalog =
    role === "admin" ? draft : products.filter((item) => item.active !== false);
  const visible = catalog.filter(item =>
    (role !== "admin" || visibility === "all" || (visibility === "public") === (item.active !== false)) &&
    [item.name, item.description].some(text => (text || "").toLowerCase().includes(query.trim().toLowerCase()))
  );
  return (
    <section className="page products-page">
      <ShellTitle
        eyebrow={role === "admin" ? "PRODUCT CATALOG" : "SALON PRODUCTS"}
        title={
          role === "admin"
            ? "Manage products"
            : "Salon products"
        }
        copy={
          role === "admin"
            ? "Add the professional brands and products used by your team."
            : "See the professional products your salon uses during services."
        }
        back={role === "admin" ? "Back to studio data" : "Back to appointments"}
        onBack={onBack}
        action={
          role === "admin" ? (
            <button
              className="primary"
              aria-busy={saving}
              disabled={saving}
              onClick={() => void save()}
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save products"}
            </button>
          ) : null
        }
      />
      <div className="panel halo-studio-tools">
        <input type="search" aria-label="Search products" placeholder="Search products or brands"
          value={query} onChange={event => setQuery(event.target.value)} />
        {role === "admin" && (
          <select aria-label="Product visibility" value={visibility} onChange={event => setVisibility(event.target.value)}>
            <option value="all">All products</option>
            <option value="public">Guest menu</option>
            <option value="hidden">Hidden</option>
          </select>
        )}
        <span className="halo-studio-pill">{visible.length} of {catalog.length}</span>
        {role === "admin" && (
          <button
            className="soft"
            onClick={() => { setQuery(""); setVisibility("all"); setDraft((items) => [...items, newProduct()]); }}
          >
            <Plus size={15} />
            Add product
          </button>
        )}
      </div>
      {!!catalog.length && !visible.length && <p className="panel halo-studio-empty">No products match these filters.</p>}
      {role === "admin" ? (
        <section className="panel product-editor">
          <div className="section-label">
            <span className="round-icon sage">
              <Package size={16} />
            </span>
            <div>
              <b>Products used in the salon</b>
              <small>Only active products are visible to guests.</small>
            </div>
          </div>
          {visible.map((item) => (
            <div className="halo-studio-product" key={item.id}>
              <div className="halo-studio-thumb">
                {item.imageUrl && (
                  <img
                    className="product-thumb"
                    src={authenticatedImageUrl(item.imageUrl)}
                    alt={`${item.name} product`}
                  />
                )}
                {!item.imageUrl && <Package size={22} />}
              </div>
              <div className="product-editor-fields">
                <input
                  aria-label="Brand or product name"
                  value={item.name}
                  placeholder="Brand or product name"
                  onChange={(event) =>
                    update(item.id, { name: event.target.value })
                  }
                />
                <input
                  aria-label="Short description"
                  value={item.description || ""}
                  placeholder="Short description"
                  onChange={(event) =>
                    update(item.id, { description: event.target.value })
                  }
                />
                <label className="preference-row">
                  <input
                    type="checkbox"
                    checked={item.active !== false}
                    onChange={(event) =>
                      update(item.id, { active: event.target.checked })
                    }
                  />
                  Show to guests
                </label>
              </div>
              <label className="soft product-upload">
                <ImagePlus size={15} />
                Upload image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) =>
                    void upload(item.id, event.target.files?.[0])
                  }
                />
              </label>
              <button
                className="icon-button"
                title="Remove product"
                onClick={() =>
                  setDraft((items) =>
                    items.filter((product) => product.id !== item.id),
                  )
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!draft.length && (
            <p className="empty-appointments">
              No products yet. Add the brands your salon uses.
            </p>
          )}
        </section>
      ) : (
        <section className="halo-studio-cards">
          {visible.map((item) => (
            <article className="panel product-card" key={item.id}>
              {item.imageUrl ? (
                <img
                  src={authenticatedImageUrl(item.imageUrl)}
                  alt={`${item.name} product`}
                />
              ) : (
                <div className="product-placeholder">
                  <Package size={28} />
                </div>
              )}
              <div>
                <h2>{item.name}</h2>
                <p>
                  {item.description ||
                    "Professional products used by the salon team."}
                </p>
              </div>
            </article>
          ))}
          {!catalog.length && (
            <section className="panel empty-appointments">
              <Package size={20} />
              <p>The salon has not published its product list yet.</p>
            </section>
          )}
        </section>
      )}
    </section>
  );
}
