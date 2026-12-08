import styles from './DashboardSkeleton.module.css';

export type DashboardSkeletonVariant = 'dashboard' | 'stats' | 'cards' | 'fullCard' | 'table' | 'pos';

interface DashboardSkeletonProps {
    variant?: DashboardSkeletonVariant;
    label?: string;
}

export function DashboardSkeleton({
    variant = 'dashboard',
    label = 'Cargando contenido...',
}: DashboardSkeletonProps) {
    return (
        <div
            className={styles['container']}
            role="status"
            aria-busy="true"
            aria-label={label}
        >
            <span className="sr-only">{label}</span>

            {(variant === 'dashboard' || variant === 'stats') && (
                <>
                    {[0, 1].map((group) => (
                        <div key={group} className={styles['statsGrid']}>
                            {[0, 1, 2, 3].map((item) => (
                                <div key={item} className={`${styles['cardSkeleton']} ${styles['statCardSkeleton']}`}>
                                    <div className={`${styles['bar']} ${styles['subtitleBar']}`} />
                                    <div className={`${styles['bar']} ${styles['valueBar']}`} />
                                </div>
                            ))}
                        </div>
                    ))}
                </>
            )}

            {(variant === 'dashboard' || variant === 'cards') && (
                <div className={styles['cardsGrid']}>
                    {[0, 1].map((item) => (
                        <div key={item} className={styles['cardSkeleton']}>
                            <div className={`${styles['bar']} ${styles['titleBar']}`} />
                            <div className={`${styles['bar']} ${styles['chartBar']}`} />
                        </div>
                    ))}
                </div>
            )}

            {(variant === 'dashboard' || variant === 'fullCard') && (
                <div className={styles['cardSkeleton']}>
                    <div className={`${styles['bar']} ${styles['titleBar']}`} />
                    <div className={`${styles['bar']} ${styles['chartBar']}`} />
                    <div className={styles['fullCardTablePreview']}>
                        {[0, 1, 2].map((row) => (
                            <div key={row} className={`${styles['bar']} ${styles['rowBar']}`} />
                        ))}
                    </div>
                </div>
            )}

            {(variant === 'dashboard' || variant === 'table') && (
                <div className={styles['tableSkeleton']}>
                    <div className={`${styles['bar']} ${styles['titleBar']}`} />
                    {[0, 1, 2, 3, 4].map((row) => (
                        <div key={row} className={`${styles['bar']} ${styles['rowBar']}`} />
                    ))}
                </div>
            )}

            {variant === 'pos' && (
                <div className={styles['posGrid']}>
                    <div className={styles['cardSkeleton']}>
                        <div className={`${styles['bar']} ${styles['titleBar']}`} />
                        <div className={`${styles['bar']} ${styles['chartBar']}`} />
                    </div>
                    <div className={styles['cardSkeleton']}>
                        <div className={`${styles['bar']} ${styles['titleBar']}`} />
                        <div className={`${styles['bar']} ${styles['chartBar']}`} />
                    </div>
                </div>
            )}
        </div>
    );
}
