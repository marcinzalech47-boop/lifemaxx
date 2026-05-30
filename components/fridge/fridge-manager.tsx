"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SkeletonCard } from "@/components/ui/skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AcneRisk, FridgeItem } from "@/lib/types/domain";

const LOCAL_STORAGE_KEY = "masscoach:fridge-items";

type FormState = {
  name: string;
  quantity_text: string;
  kcal_per_100g: string;
  protein_per_100g: string;
  carbs_per_100g: string;
  fat_per_100g: string;
  acne_risk: AcneRisk;
  tags: string;
  expires_at: string;
};

type FilterKey = "all" | "calorie" | "protein" | "low-acne" | "quick";

const emptyForm: FormState = {
  name: "",
  quantity_text: "",
  kcal_per_100g: "",
  protein_per_100g: "",
  carbs_per_100g: "",
  fat_per_100g: "",
  acne_risk: "medium",
  tags: "",
  expires_at: "",
};

const filters: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "calorie", label: "Calorie" },
  { key: "protein", label: "Protein" },
  { key: "low-acne", label: "Low acne" },
  { key: "quick", label: "Quick" },
];

const seedItems: FridgeItem[] = [
  createSeedItem("jajka", "10 szt.", 143, 13, 1, 10, "low", ["protein", "quick"]),
  createSeedItem("ryż", "1 kg", 360, 7, 80, 1, "low", ["carbs", "quick"]),
  createSeedItem("makaron", "500 g", 370, 13, 75, 2, "medium", ["carbs", "quick"]),
  createSeedItem("oliwa", "500 ml", 884, 0, 0, 100, "low", ["calorie", "quick"]),
  createSeedItem("kurczak", "600 g", 165, 31, 0, 4, "low", ["protein"]),
  createSeedItem("awokado", "2 szt.", 160, 2, 9, 15, "low", ["calorie", "quick"]),
  createSeedItem("masło orzechowe 100%", "350 g", 590, 25, 20, 50, "medium", [
    "calorie",
    "quick",
  ]),
  createSeedItem("tortilla", "6 szt.", 310, 8, 50, 8, "medium", ["quick"]),
  createSeedItem("banan", "5 szt.", 89, 1, 23, 0, "medium", ["quick"]),
  createSeedItem("orzechy", "300 g", 607, 20, 21, 54, "low", ["calorie", "quick"]),
  createSeedItem("mleko krowie", "1 l", 64, 3, 5, 4, "high", ["drink"]),
];

function createSeedItem(
  name: string,
  quantityText: string,
  kcal: number,
  protein: number,
  carbs: number,
  fat: number,
  acneRisk: AcneRisk,
  tags: string[],
): FridgeItem {
  return {
    id: `seed-${name}`,
    name,
    quantity_text: quantityText,
    kcal_per_100g: kcal,
    protein_per_100g: protein,
    carbs_per_100g: carbs,
    fat_per_100g: fat,
    acne_risk: acneRisk,
    tags,
    expires_at: null,
    created_at: new Date().toISOString(),
  };
}

function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function toOptionalNumber(value: string) {
  if (!value.trim()) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
}

function tagsToInput(tags: string[]) {
  return tags.join(", ");
}

function sortItems(items: FridgeItem[]) {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, "pl"));
}

function loadLocalItems() {
  try {
    const rawItems = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!rawItems) {
      saveLocalItems(seedItems);
      return seedItems;
    }

    const parsedItems = JSON.parse(rawItems) as FridgeItem[];
    if (parsedItems.length === 0) {
      saveLocalItems(seedItems);
      return seedItems;
    }

    return sortItems(parsedItems);
  } catch {
    saveLocalItems(seedItems);
    return seedItems;
  }
}

function saveLocalItems(items: FridgeItem[]) {
  window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(sortItems(items)));
}

function itemToForm(item: FridgeItem): FormState {
  return {
    name: item.name,
    quantity_text: item.quantity_text ?? "",
    kcal_per_100g: item.kcal_per_100g?.toString() ?? "",
    protein_per_100g: item.protein_per_100g?.toString() ?? "",
    carbs_per_100g: item.carbs_per_100g?.toString() ?? "",
    fat_per_100g: item.fat_per_100g?.toString() ?? "",
    acne_risk: item.acne_risk,
    tags: tagsToInput(item.tags),
    expires_at: item.expires_at ?? "",
  };
}

function formToItemInput(form: FormState) {
  return {
    name: form.name.trim(),
    quantity_text: form.quantity_text.trim() || null,
    kcal_per_100g: toOptionalNumber(form.kcal_per_100g),
    protein_per_100g: toOptionalNumber(form.protein_per_100g),
    carbs_per_100g: toOptionalNumber(form.carbs_per_100g),
    fat_per_100g: toOptionalNumber(form.fat_per_100g),
    acne_risk: form.acne_risk,
    tags: parseTags(form.tags),
    expires_at: form.expires_at || null,
  };
}

function riskClass(risk: AcneRisk) {
  if (risk === "low") {
    return "border-emerald-400/30 bg-emerald-400/10 text-emerald-200";
  }

  if (risk === "high") {
    return "border-red-400/30 bg-red-500/10 text-red-200";
  }

  return "border-amber-300/30 bg-amber-300/10 text-amber-100";
}

function matchesFilter(item: FridgeItem, filter: FilterKey) {
  if (filter === "all") {
    return true;
  }

  if (filter === "calorie") {
    return (item.kcal_per_100g ?? 0) >= 250 || item.tags.includes("calorie");
  }

  if (filter === "protein") {
    return (item.protein_per_100g ?? 0) >= 15 || item.tags.includes("protein");
  }

  if (filter === "low-acne") {
    return item.acne_risk === "low";
  }

  return item.tags.includes("quick");
}

export function FridgeManager() {
  const [items, setItems] = useState<FridgeItem[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editForm, setEditForm] = useState<FormState>(emptyForm);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [storageMode, setStorageMode] = useState<"loading" | "supabase" | "mock">(
    "loading",
  );
  const [message, setMessage] = useState("");

  const filteredItems = useMemo(
    () => items.filter((item) => matchesFilter(item, filter)),
    [items, filter],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadItems() {
      setIsLoading(true);

      if (!hasSupabaseEnv()) {
        if (!isMounted) {
          return;
        }

        setItems(loadLocalItems());
        setStorageMode("mock");
        setMessage("Mock mode: add Supabase env vars to persist fridge items.");
        setIsLoading(false);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        if (!isMounted) {
          return;
        }

        setItems(loadLocalItems());
        setStorageMode("mock");
        setMessage("Mock mode: Supabase is configured, but no user is signed in yet.");
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("fridge_items")
        .select(
          "id,name,quantity_text,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,acne_risk,tags,expires_at,created_at",
        )
        .order("name", { ascending: true });

      if (!isMounted) {
        return;
      }

      if (error) {
        setItems(loadLocalItems());
        setStorageMode("mock");
        setMessage(`Mock mode: Supabase read failed (${error.message}).`);
      } else if (!data || data.length === 0) {
        setItems(seedItems);
        setStorageMode("mock");
        saveLocalItems(seedItems);
        setMessage("Seeded example fridge locally. Add products after auth to sync.");
      } else {
        setItems(sortItems(data));
        setStorageMode("supabase");
        setMessage("Synced with Supabase.");
      }

      setIsLoading(false);
    }

    loadItems();

    return () => {
      isMounted = false;
    };
  }, []);

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const itemInput = formToItemInput(form);
    if (!itemInput.name) {
      setMessage("Add a product name.");
      return;
    }

    setIsSaving(true);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data, error } = await supabase
          .from("fridge_items")
          .insert({ ...itemInput, user_id: user.id })
          .select(
            "id,name,quantity_text,kcal_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,acne_risk,tags,expires_at,created_at",
          )
          .single();

        if (!error && data) {
          setItems((currentItems) => sortItems([data, ...currentItems]));
          setForm(emptyForm);
          setIsFormOpen(false);
          setMessage("Product saved to Supabase.");
          setIsSaving(false);
          return;
        }

        setMessage(error?.message ?? "Supabase save failed. Product saved locally.");
      }
    }

    const localItem: FridgeItem = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...itemInput,
    };
    const nextItems = sortItems([localItem, ...items]);

    setItems(nextItems);
    saveLocalItems(nextItems);
    setForm(emptyForm);
    setIsFormOpen(false);
    setStorageMode("mock");
    setMessage("Product saved in local mock storage.");
    setIsSaving(false);
  }

  function startEditing(item: FridgeItem) {
    setEditingId(item.id);
    setEditForm(itemToForm(item));
  }

  async function saveEdit(itemId: string) {
    const updates = formToItemInput(editForm);
    if (!updates.name) {
      setMessage("Product name cannot be empty.");
      return;
    }

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("fridge_items")
        .update(updates)
        .eq("id", itemId);

      if (error) {
        setMessage(`Update failed: ${error.message}`);
        return;
      }

      setMessage("Product updated in Supabase.");
    } else {
      setMessage("Product updated in local mock storage.");
    }

    const nextItems = sortItems(
      items.map((item) => (item.id === itemId ? { ...item, ...updates } : item)),
    );

    setItems(nextItems);
    saveLocalItems(nextItems);
    setEditingId(null);
  }

  async function deleteItem(itemId: string) {
    const nextItems = items.filter((item) => item.id !== itemId);

    if (storageMode === "supabase") {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("fridge_items").delete().eq("id", itemId);

      if (error) {
        setMessage(`Delete failed: ${error.message}`);
        return;
      }

      setMessage("Product deleted from Supabase.");
    } else {
      setMessage("Product deleted from local mock storage.");
    }

    setItems(nextItems);
    saveLocalItems(nextItems);
  }

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-sm font-medium text-accent">Kitchen</p>
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-normal">Fridge</h1>
            <p className="mt-1 text-sm text-slate-400">
              Products ready for fast 15 min meals.
            </p>
          </div>
          <Button size="sm" onClick={() => setIsFormOpen((isOpen) => !isOpen)}>
            + Product
          </Button>
        </div>
      </header>

      <Card className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">{items.length}</p>
          <p className="text-xs text-slate-400">items</p>
        </div>
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">
            {items.filter((item) => item.kcal_per_100g && item.kcal_per_100g >= 250).length}
          </p>
          <p className="text-xs text-slate-400">calorie</p>
        </div>
        <div className="rounded-lg bg-muted px-2 py-3">
          <p className="font-semibold">
            {items.filter((item) => item.acne_risk === "low").length}
          </p>
          <p className="text-xs text-slate-400">low risk</p>
        </div>
      </Card>

      {message ? (
        <p className="rounded-lg border border-white/10 bg-muted px-3 py-2 text-xs text-slate-300">
          {message}
        </p>
      ) : null}

      {isFormOpen ? (
        <ProductForm
          form={form}
          isSaving={isSaving}
          onChange={setForm}
          onSubmit={addItem}
          submitLabel={isSaving ? "Saving..." : "Save product"}
        />
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Products</h2>
          <p className="text-xs uppercase tracking-wider text-slate-500">
            {storageMode === "supabase" ? "Supabase" : "Mock"}
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {filters.map((filterItem) => (
            <button
              className={`h-9 shrink-0 rounded-lg px-3 text-xs font-semibold transition ${
                filter === filterItem.key
                  ? "bg-accent text-slate-950"
                  : "bg-muted text-slate-300"
              }`}
              key={filterItem.key}
              onClick={() => setFilter(filterItem.key)}
              type="button"
            >
              {filterItem.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <SkeletonCard />
        ) : null}

        {!isLoading && filteredItems.length === 0 ? (
          <Card>
            <p className="font-semibold">No products match this filter</p>
            <p className="mt-1 text-sm text-slate-400">
              Add products or switch back to All.
            </p>
          </Card>
        ) : null}

        {filteredItems.map((item) => (
          <Card key={item.id} className="space-y-3">
            {editingId === item.id ? (
              <div className="space-y-3">
                <ProductFields form={editForm} onChange={setEditForm} />
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => saveEdit(item.id)} type="button">
                    Save
                  </Button>
                  <Button
                    className="border border-white/10 bg-muted text-white hover:bg-slate-700"
                    onClick={() => setEditingId(null)}
                    type="button"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-sm text-slate-400">
                      {item.quantity_text ?? "No quantity"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-1 text-xs font-semibold ${riskClass(
                      item.acne_risk,
                    )}`}
                  >
                    {item.acne_risk}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <MacroStat label="kcal" value={item.kcal_per_100g} />
                  <MacroStat label="P" value={item.protein_per_100g} />
                  <MacroStat label="C" value={item.carbs_per_100g} />
                  <MacroStat label="F" value={item.fat_per_100g} />
                </div>

                <div className="flex flex-wrap gap-2">
                  {item.tags.map((tag) => (
                    <span
                      className="rounded-full bg-muted px-2 py-1 text-xs text-slate-300"
                      key={tag}
                    >
                      {tag}
                    </span>
                  ))}
                  {item.expires_at ? (
                    <span className="rounded-full bg-muted px-2 py-1 text-xs text-slate-300">
                      expires {item.expires_at}
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    className="h-9 border border-white/10 bg-muted text-white hover:bg-slate-700"
                    onClick={() => startEditing(item)}
                    type="button"
                  >
                    Edit
                  </Button>
                  <Button
                    className="h-9 border border-red-400/30 bg-red-500/10 text-red-200 hover:bg-red-500/20"
                    onClick={() => deleteItem(item.id)}
                    type="button"
                  >
                    Delete
                  </Button>
                </div>
              </>
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}

function MacroStat({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg bg-muted px-2 py-2">
      <p className="font-semibold">{value ?? "--"}</p>
      <p className="text-slate-400">{label}/100g</p>
    </div>
  );
}

function ProductForm({
  form,
  isSaving,
  onChange,
  onSubmit,
  submitLabel,
}: {
  form: FormState;
  isSaving: boolean;
  onChange: (form: FormState) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submitLabel: string;
}) {
  return (
    <Card>
      <form className="space-y-3" onSubmit={onSubmit}>
        <ProductFields form={form} onChange={onChange} />
        <Button className="w-full" disabled={isSaving} type="submit">
          {submitLabel}
        </Button>
      </form>
    </Card>
  );
}

function ProductFields({
  form,
  onChange,
}: {
  form: FormState;
  onChange: (form: FormState) => void;
}) {
  return (
    <div className="space-y-3">
      <Input
        placeholder="Product name"
        value={form.name}
        onChange={(event) => onChange({ ...form, name: event.target.value })}
      />
      <Input
        placeholder="Quantity"
        value={form.quantity_text}
        onChange={(event) => onChange({ ...form, quantity_text: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-2">
        <Input
          inputMode="numeric"
          placeholder="kcal / 100g"
          type="number"
          value={form.kcal_per_100g}
          onChange={(event) =>
            onChange({ ...form, kcal_per_100g: event.target.value })
          }
        />
        <Input
          inputMode="decimal"
          placeholder="protein / 100g"
          type="number"
          value={form.protein_per_100g}
          onChange={(event) =>
            onChange({ ...form, protein_per_100g: event.target.value })
          }
        />
        <Input
          inputMode="decimal"
          placeholder="carbs / 100g"
          type="number"
          value={form.carbs_per_100g}
          onChange={(event) =>
            onChange({ ...form, carbs_per_100g: event.target.value })
          }
        />
        <Input
          inputMode="decimal"
          placeholder="fat / 100g"
          type="number"
          value={form.fat_per_100g}
          onChange={(event) =>
            onChange({ ...form, fat_per_100g: event.target.value })
          }
        />
      </div>
      <div className="grid grid-cols-[1fr_1.2fr] gap-2">
        <select
          className="h-12 rounded-lg border border-white/10 bg-muted px-4 text-sm text-white outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
          value={form.acne_risk}
          onChange={(event) =>
            onChange({ ...form, acne_risk: event.target.value as AcneRisk })
          }
        >
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
        </select>
        <Input
          type="date"
          value={form.expires_at}
          onChange={(event) => onChange({ ...form, expires_at: event.target.value })}
        />
      </div>
      <Input
        placeholder="tags, comma separated"
        value={form.tags}
        onChange={(event) => onChange({ ...form, tags: event.target.value })}
      />
    </div>
  );
}
