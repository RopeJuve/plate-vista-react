import { useEffect, useState, type ReactNode } from "react";
import { useStateContext } from "../../contexts/ContextProvider";
import { useMenu } from "../../features/guest-ordering/MenuProvider";
import { visibleMenuItems } from "../../features/guest-ordering/menu";
import CategoriesCustomer from "./CategoriesCustomer";
import MenuItemsList from "./MenuItemsList";
import SkeletonList from "./SkeletonList";

/** The menu as every guest browses it, by category or by search, whether they sit at a table or order ahead. */
const MenuBrowser = ({
  header,
  locked,
  children,
}: {
  /** Stays on screen above the categories: the restaurant, the search and any notices. */
  header: ReactNode;
  /** Nothing can be added to the cart right now. */
  locked?: boolean;
  /** Below the dishes: the footer and the cart. */
  children?: ReactNode;
}) => {
  const { items, categories, loading, error, reload } = useMenu();
  const { search } = useStateContext();
  const [selectedCategory, setSelectedCategory] = useState("");
  const searching = Boolean(search.trim());

  useEffect(() => {
    if (!selectedCategory && categories[0]) {
      setSelectedCategory(categories[0]);
    }
  }, [categories, selectedCategory]);

  return (
    <div className="min-h-dvh bg-paper pb-28 text-ink">
      <header className="sticky top-0 z-30 border-b border-ink/[0.07] bg-paper/95 backdrop-blur-sm">
        {header}
        <CategoriesCustomer
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          categories={categories}
        />
        {searching && <div className="h-3" />}
      </header>
      <main>
        {error ? (
          <div className="mx-auto flex max-w-sm flex-col items-center gap-4 px-6 py-20 text-center">
            <p className="text-lg font-bold" role="alert">
              {error}
            </p>
            <button
              type="button"
              className="h-11 rounded-md bg-ink px-5 font-semibold text-paper hover:bg-ink/85"
              onClick={reload}
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <SkeletonList itemsCount={6} isLoading={loading} />
            <MenuItemsList
              items={visibleMenuItems(items, search, selectedCategory)}
              isLoading={loading}
              locked={locked}
              heading={searching ? `Results for “${search.trim()}”` : selectedCategory}
              emptyMessage={searching ? "No dishes match that search." : "Nothing in this category yet."}
            />
          </>
        )}
      </main>
      {children}
    </div>
  );
};

export default MenuBrowser;
