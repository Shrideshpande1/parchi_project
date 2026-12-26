import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { SearchInput } from '../components/ui/Field.jsx';
import { ItemTile } from '../components/ui/Tile.jsx';
import { EmptyState, ErrorState, TileSkeleton } from '../components/ui/Feedback.jsx';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { CategorySheet } from '../components/CategorySheet.jsx';
import { useItemSearch, useShopKey } from '../hooks/useQueries.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { useIsOwner } from '../store/authStore.js';

export default function CategoryPage() {
  const { id } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const isOwner = useIsOwner();
  const shopId = useShopKey();

  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim(), 250);
  const [itemSheet, setItemSheet] = useState(false);
  const [editCategory, setEditCategory] = useState(false);

  // "none" is not a category, it is the absence of one: the shelf for
  // everything the shop sells that fits none of the others. The API already
  // filters on it; there is simply no record to fetch.
  const loose = id === 'none';

  const category = useQuery({
    queryKey: ['category', shopId, id],
    queryFn: () => api.categories.get(id),
    enabled: Boolean(id && shopId && !loose),
    select: (d) => d.category,
  });

  // the search stays inside this category: it narrows the shelf you are on
  const items = useItemSearch(search, { categoryId: id });

  return (
    <Screen>
      <AppBar
        title={loose ? t('home.other') : category.data?.name || t('home.categories')}
        subtitle={
          category.data?.localName ||
          // while searching the count is the match count, not the shelf's
          (!search && items.total ? `${items.total} ${t('common.items')}` : ' ')
        }
        back={() => navigate(-1)}
        actions={
          // there is nothing to rename or recolour about "no category"
          isOwner && !loose ? (
            <IconButton icon="edit" label={t('common.edit')} size={44} onClick={() => setEditCategory(true)} />
          ) : null
        }
      />

      <PageBody>
        <div className="sticky top-0 z-20 -mx-gutter-lg px-gutter-lg pb-gutter-sm
          bg-light-background/95 dark:bg-dark-background/95 backdrop-blur">
          <SearchInput
            placeholder={t('category.searchPlaceholder')}
            aria-label={t('category.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {items.isError ? (
          <ErrorState error={items.error} onRetry={items.refetch} />
        ) : items.isLoading ? (
          <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
            <TileSkeleton count={6} />
          </div>
        ) : items.items.length ? (
          <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
            {items.items.map((item, i) => (
              <ItemTile key={item.id} item={item} index={i} onClick={() => navigate(`/v/${item.id}`)} />
            ))}
          </div>
        ) : search ? (
          <EmptyState icon="search_off" title={t('category.noResults', { q: search })} />
        ) : (
          <EmptyState
            icon="inventory_2"
            title={t('category.empty')}
            actionLabel={isOwner ? t('category.emptyCta') : undefined}
            onAction={() => setItemSheet(true)}
          />
        )}

        {isOwner && items.items.length > 0 && (
          <Button variant="outline" full icon="add_a_photo" onClick={() => setItemSheet(true)}>
            {t('category.addItem')}
          </Button>
        )}
      </PageBody>

      {/* undefined, not "none": the sheet reads a falsy categoryId as "ask
          me", and asking is right here -- this shelf has no id to pin an
          item to */}
      <ItemSheet
        open={itemSheet}
        onClose={() => setItemSheet(false)}
        categoryId={loose ? undefined : id}
      />
      <CategorySheet
        open={editCategory}
        onClose={() => {
          setEditCategory(false);
          category.refetch();
        }}
        category={category.data}
      />
    </Screen>
  );
}
