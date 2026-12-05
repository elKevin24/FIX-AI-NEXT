'use client';

import { useCallback, useMemo } from 'react';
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
                setParams({ sort: null, order: null });
            } else {
                setParams({ sort: first.id, order: first.desc ? 'desc' : 'asc' });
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
