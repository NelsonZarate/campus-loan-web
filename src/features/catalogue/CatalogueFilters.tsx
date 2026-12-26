import { Search, SlidersHorizontal } from "lucide-react";
type Props = {
  categories: string[];
  query: string;
  category: string;
  setCategory: (category: string) => void;
  setQuery: (query: string) => void;
};
export function CatalogueFilters({
  query,
  category,
  setQuery,
  setCategory,
  categories,
}: Props) {
  return (
    <div className="controls">
      <label className="search">
        <Search />
        <input
          type="search"
          aria-label="Search devices"
          placeholder="Search devices..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label className="filter">
        <SlidersHorizontal />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
