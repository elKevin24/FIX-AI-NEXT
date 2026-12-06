'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';

export function useUrlTableState() {
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const router = useRouter();

    const getParam = useCallback(
        (key: string, defaultValue = ''): string => {
            return searchParams.get(key) ?? defaultValue;
        },
        [searchParams]
    );

    const setParams = useCallback(
        (updates: Record<string, string | null | undefined>) => {
            const params = new URLSearchParams(searchParams.toString());
            for (const [key, value] of Object.entries(updates)) {
                if (!value) {
                    params.delete(key);
                } else {
                    params.set(key, value);
                }
            }
            const qs = params.toString();
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        },
        [pathname, router, searchParams]
    );

    const sortCol = searchParams.get('sort');
    const sortOrder = searchParams.get('order');

    const sorting: SortingState = useMemo(() => {
        if (!sortCol) return [];
        return [{ id: sortCol, desc: sortOrder === 'desc' }];
    }, [sortCol, sortOrder]);

    const onSortingChange: OnChangeFn<SortingState> = useCallback(
        (updater) => {
            const next = typeof updater === 'function' ? updater(sorting) : updater;
            const first = next[0];
            if (!first) {
                setParams({ sort: null, order: null, page: null });
            } else {
                setParams({ sort: first.id, order: first.desc ? 'desc' : 'asc', page: null });
            }
        },
        [setParams, sorting]
    );

    return {
        getParam,
        setParams,
        sorting,
        onSortingChange,
    };
}

/**
 * Input controlado local con sincronización debounced a `searchParams`
 * para evitar pérdida de pulsaciones al escribir rápido en tablas.
 */
export function useDebouncedUrlSearch(paramKey = 'search', delayMs = 220) {
    const { getParam, setParams } = useUrlTableState();
    const initialValue = getParam(paramKey, '');
    const [value, setValue] = useState(initialValue);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const onChangeValue = useCallback(
        (nextValue: string) => {
            setValue(nextValue);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => {
                setParams({ [paramKey]: nextValue || null, page: null });
            }, delayMs);
        },
        [delayMs, paramKey, setParams]
    );

    return [value, onChangeValue] as const;
}

/**
 * Calcula ventana de paginación sincronizada con el parámetro `?page=` de la URL.
 */
export function useUrlPagination(totalItems: number, pageSize = 20) {
    const { getParam } = useUrlTableState();
    const rawPage = Number(getParam('page', '1'));
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const currentPage = Number.isFinite(rawPage) && rawPage >= 1
        ? Math.min(Math.floor(rawPage), totalPages)
        : 1;

    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;

    return {
        currentPage,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPrevPage: currentPage > 1,
        startIndex,
        endIndex,
    };
}
