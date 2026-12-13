'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Download,
  HelpCircle,
  MoreHorizontal,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  DropdownMenu,
  EmptyState,
  Input,
  LocaleSwitcher,
  PageHeader,
  Select,
  StatusBadge,
  Switch,
  Tabs,
  Textarea,
  ThemeSwitcher,
  Tooltip,
} from '@/components/ui';
import { useLocale } from '@/contexts/LocaleContext';
import styles from './design-system.module.css';

type TicketFilter = 'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';

interface SampleOrderRow {
  ticket: string;
  device: string;
  technician: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  total: string;
}

const SAMPLE_ROWS: SampleOrderRow[] = [
  {
    ticket: 'TK-2026-0412',
    device: 'ThinkPad X1 Carbon Gen 11',
    technician: 'Carlos Méndez',
    status: 'IN_PROGRESS',
    total: '$185.00',
  },
  {
    ticket: 'TK-2026-0413',
    device: 'MacBook Pro 14 M3',
    technician: 'Ana Morales',
    status: 'OPEN',
    total: '$95.00',
  },
  {
    ticket: 'TK-2026-0414',
    device: 'Epson EcoTank L3250',
    technician: 'Luis Herrera',
    status: 'RESOLVED',
    total: '$62.50',
  },
];

const COLOR_TOKENS = [
  { name: 'Canvas (60%)', token: '--color-bg-primary', className: 'swatchBgPrimary' },
  { name: 'Subtle Surface', token: '--color-bg-secondary', className: 'swatchBgSecondary' },
  { name: 'Card Surface (30%)', token: '--color-surface', className: 'swatchSurface' },
  { name: 'Primary Accent (10%)', token: '--color-primary-600', className: 'swatchPrimary' },
  { name: 'Success', token: '--color-success-600', className: 'swatchSuccess' },
  { name: 'Warning', token: '--color-warning-500', className: 'swatchWarning' },
  { name: 'Error', token: '--color-error-600', className: 'swatchError' },
  { name: 'Info', token: '--color-info-600', className: 'swatchInfo' },
] as const;

const CHART_TOKENS = [
  { name: 'Chart Series 1', token: '--color-chart-1', className: 'swatchChart1' },
  { name: 'Chart Series 2', token: '--color-chart-2', className: 'swatchChart2' },
  { name: 'Chart Series 3', token: '--color-chart-3', className: 'swatchChart3' },
  { name: 'Chart Series 4', token: '--color-chart-4', className: 'swatchChart4' },
  { name: 'Chart Series 5', token: '--color-chart-5', className: 'swatchChart5' },
  { name: 'Chart Series 6', token: '--color-chart-6', className: 'swatchChart6' },
  { name: 'Chart Neutral', token: '--color-chart-neutral', className: 'swatchChartNeutral' },
] as const;

export default function DesignSystemClient() {
  const { locale } = useLocale();
  const isEn = locale === 'en';
  const [filter, setFilter] = useState<TicketFilter>('ALL');
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [sampleName, setSampleName] = useState('Distribuidora Electrónica S.A.');
  const [samplePriority, setSamplePriority] = useState('HIGH');
  const [autoDeductStock, setAutoDeductStock] = useState(true);
  const [notifyWhatsApp, setNotifyWhatsApp] = useState(false);
  const [requireApproval, setRequireApproval] = useState(true);
  const [partialSelection, setPartialSelection] = useState(false);
  const [lastMenuAction, setLastMenuAction] = useState<string>('');

  const visibleRows =
    filter === 'ALL'
      ? SAMPLE_ROWS
      : SAMPLE_ROWS.filter((row) => row.status === filter);

  const handleLoadingPreview = () => {
    setIsLoadingDemo(true);
    window.setTimeout(() => setIsLoadingDemo(false), 900);
  };

  return (
    <div className={styles['page']}>
      <header className={styles['topBar']}>
        <div className={styles['topBarInner']}>
          <Link href="/" className={styles['brand']}>
            FIX Workshop
          </Link>
          <nav className={styles['topNavLinks']} aria-label="Design system sections">
            <a href="#tokens" className={styles['topNavLink']}>
              {isEn ? 'Tokens' : 'Tokens'}
            </a>
            <a href="#typography" className={styles['topNavLink']}>
              {isEn ? 'Typography' : 'Tipografía'}
            </a>
            <a href="#components" className={styles['topNavLink']}>
              {isEn ? 'Components' : 'Componentes'}
            </a>
            <a href="#data-grid" className={styles['topNavLink']}>
              {isEn ? 'Data Grid' : 'Tablas'}
            </a>
          </nav>
          <Button as={Link} href="/login" variant="primary" size="sm">
            {isEn ? 'Sign in' : 'Iniciar sesión'}
          </Button>
        </div>
      </header>

      <main id="main-content" className={styles['main']}>
        <PageHeader
          breadcrumbs={[
            { label: 'FIX Workshop', href: '/' },
            { label: 'Design System' },
          ]}
          title={isEn ? 'FIX Workshop Design System' : 'Sistema de Diseño FIX Workshop'}
          meta="WCAG AA · 4 Themes · ES/EN"
          description={
            isEn
              ? 'Living catalog of semantic & chart tokens, typographic scale, accessible primitives, and tabular data patterns powering the workshop platform.'
              : 'Catálogo vivo de tokens semánticos y de gráficos, escala tipográfica, primitivos accesibles y tablas de datos numéricos de la plataforma.'
          }
          actions={
            <Button as={Link} href="/register" variant="secondary" size="sm">
              {isEn ? 'Create workshop' : 'Crear taller'}
            </Button>
          }
        />

        <div className={styles['toolbar']}>
          <div className={styles['toolbarMeta']}>
            <span>Plus Jakarta Sans</span>
            <span aria-hidden="true">·</span>
            <span>DM Sans</span>
            <span aria-hidden="true">·</span>
            <span>JetBrains Mono</span>
            <span aria-hidden="true">·</span>
            <span>60-30-10 Token Discipline</span>
          </div>
          <div className={styles['toolbarControls']}>
            <LocaleSwitcher />
            <ThemeSwitcher />
          </div>
        </div>

        <section id="tokens" className={styles['section']}>
          <div className={styles['sectionHeader']}>
            <h2 className={styles['sectionTitle']}>
              {isEn ? '01. Semantic & Chart Color Tokens' : '01. Tokens Semánticos y de Gráficos'}
            </h2>
            <p className={styles['sectionDesc']}>
              {isEn
                ? 'Switch between Light, Light Colorblind, Dark, and Dark Colorblind above to inspect live Okabe-Ito contrast adaptation.'
                : 'Cambia entre Light, Light Colorblind, Dark y Dark Colorblind arriba para verificar la adaptación Okabe-Ito en vivo.'}
            </p>
          </div>
          <div className={styles['swatchGrid']}>
            {COLOR_TOKENS.map((item) => (
              <div key={item.token} className={styles['swatchCard']}>
                <div className={`${styles['swatchPreview']} ${styles[item.className]}`} />
                <div className={styles['swatchMeta']}>
                  <span className={styles['swatchName']}>{item.name}</span>
                  <span className={styles['swatchToken']}>{item.token}</span>
                </div>
              </div>
            ))}
          </div>

          <div className={styles['subSectionHeader']}>
            <h3 className={styles['subSectionTitle']}>
              {isEn ? 'Data Visualization Palette' : 'Paleta de Visualización de Datos'}
            </h3>
          </div>
          <div className={styles['swatchGrid']}>
            {CHART_TOKENS.map((item) => (
              <div key={item.token} className={styles['swatchCard']}>
                <div className={`${styles['swatchPreview']} ${styles[item.className]}`} />
                <div className={styles['swatchMeta']}>
                  <span className={styles['swatchName']}>{item.name}</span>
                  <span className={styles['swatchToken']}>{item.token}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="typography" className={styles['section']}>
          <div className={styles['sectionHeader']}>
            <h2 className={styles['sectionTitle']}>
              {isEn ? '02. Typographic Hierarchy (2+1 Rule)' : '02. Jerarquía Tipográfica (Regla 2+1)'}
            </h2>
            <p className={styles['sectionDesc']}>
              {isEn
                ? 'Balanced display titles, high-scannability body prose, and tabular monospace figures for ticket codes, SKUs, and invoices.'
                : 'Títulos display balanceados, cuerpo legible para formularios densos y cifras monoespaciadas tabulares para folios, SKUs y facturas.'}
            </p>
          </div>
          <div className={styles['typeList']}>
            <div className={styles['typeRow']}>
              <span className={styles['typeLabel']}>Display · Plus Jakarta Sans</span>
              <span className={styles['typeSampleDisplay']}>
                {isEn ? 'Multi-Tenant Workshop Control' : 'Control Multi-Taller de Precisión'}
              </span>
            </div>
            <div className={styles['typeRow']}>
              <span className={styles['typeLabel']}>Section · Plus Jakarta Sans</span>
              <span className={styles['typeSampleHeading']}>
                {isEn ? 'Active Repair Queue & Inventory Sync' : 'Cola Activa de Reparaciones e Inventario'}
              </span>
            </div>
            <div className={styles['typeRow']}>
              <span className={styles['typeLabel']}>Body · DM Sans (16px / 1.5)</span>
              <span className={styles['typeSampleBody']}>
                {isEn
                  ? 'Every ticket update, part allocation, and POS receipt executes atomically inside tenant-isolated transactions.'
                  : 'Cada actualización de ticket, asignación de repuesto y venta POS se ejecuta de forma atómica con aislamiento por taller.'}
              </span>
            </div>
            <div className={styles['typeRow']}>
              <span className={styles['typeLabel']}>Tabular · JetBrains Mono</span>
              <span className={styles['typeSampleMono']}>
                TK-2026-0412 · INV-000184 · SKU-SSD-512G · $1,240.50
              </span>
            </div>
          </div>
        </section>

        <section id="components" className={styles['section']}>
          <div className={styles['sectionHeader']}>
            <h2 className={styles['sectionTitle']}>
              {isEn ? '03. Interactive Primitives' : '03. Primitivos Interactivos'}
            </h2>
            <p className={styles['sectionDesc']}>
              {isEn
                ? 'Crisp <=160ms compositor feedback, 44px minimum touch targets, single-elevation cards, WAI-ARIA menus, and non-color-only status badges.'
                : 'Feedback táctil <=160ms, objetivos táctiles mínimos de 44px, tarjetas de elevación única, menús WAI-ARIA y etiquetas con icono semántico.'}
            </p>
          </div>

          <div className={styles['specimenGrid']}>
            <Card>
              <CardHeader>
                <CardTitle>{isEn ? 'Buttons & States' : 'Botones y Estados'}</CardTitle>
                <CardDescription>
                  {isEn ? 'Click Loading to test busy feedback.' : 'Haz clic en Cargando para probar el estado ocupado.'}
                </CardDescription>
              </CardHeader>
              <CardBody>
                <div className={styles['stackSm']}>
                  <div className={styles['rowWrap']}>
                    <Button variant="primary" leftIcon={<Plus size={16} aria-hidden="true" />}>
                      {isEn ? 'New Ticket' : 'Nuevo Ticket'}
                    </Button>
                    <Button variant="secondary">
                      {isEn ? 'Export CSV' : 'Exportar CSV'}
                    </Button>
                    <Button variant="outline">
                      {isEn ? 'Filter' : 'Filtrar'}
                    </Button>
                    <Button variant="ghost">
                      {isEn ? 'Cancel' : 'Cancelar'}
                    </Button>
                  </div>
                  <div className={styles['rowWrap']}>
                    <Button variant="success" size="sm" leftIcon={<CheckCircle2 size={15} aria-hidden="true" />}>
                      {isEn ? 'Approve' : 'Aprobar'}
                    </Button>
                    <Button variant="danger" size="sm">
                      {isEn ? 'Revoke' : 'Revocar'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      isLoading={isLoadingDemo}
                      onClick={handleLoadingPreview}
                    >
                      {isEn ? 'Test Loading' : 'Probar Carga'}
                    </Button>
                  </div>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{isEn ? 'Status Badges & Alerts' : 'Estados de Ticket y Alertas'}</CardTitle>
                <CardDescription>
                  {isEn
                    ? 'Non-color-only status indicators paired with semantic alerts.'
                    : 'Indicadores con icono + texto que no dependen solo del color.'}
                </CardDescription>
              </CardHeader>
              <CardBody>
                <div className={styles['stackSm']}>
                  <div className={styles['rowWrap']}>
                    <StatusBadge status="OPEN" locale={locale} />
                    <StatusBadge status="IN_PROGRESS" locale={locale} />
                    <StatusBadge status="WAITING_FOR_PARTS" locale={locale} />
                    <StatusBadge status="WAITING_APPROVAL" locale={locale} />
                    <StatusBadge status="RESOLVED" locale={locale} />
                    <StatusBadge status="CLOSED" locale={locale} />
                    <StatusBadge status="CANCELLED" locale={locale} />
                  </div>
                  <div className={styles['rowWrap']}>
                    <Badge variant="primary">{isEn ? 'Priority High' : 'Prioridad Alta'}</Badge>
                    <Badge variant="warning">{isEn ? 'Low Stock' : 'Stock Bajo'}</Badge>
                    <Badge variant="gray">{isEn ? 'Draft' : 'Borrador'}</Badge>
                  </div>
                  <Alert variant="success">
                    {isEn
                      ? 'Purchase order received and stock updated atomically.'
                      : 'Orden de compra recibida y stock incrementado atómicamente.'}
                  </Alert>
                  <Alert variant="warning">
                    {isEn
                      ? '3 replacement parts are below their minimum threshold.'
                      : '3 repuestos están por debajo del umbral mínimo de stock.'}
                  </Alert>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{isEn ? 'Form Controls' : 'Controles de Formulario'}</CardTitle>
                <CardDescription>
                  {isEn ? 'Stable focus rings without layout shift.' : 'Anillos de foco estables sin saltos verticales.'}
                </CardDescription>
              </CardHeader>
              <CardBody>
                <Input
                  id="ds-supplier"
                  label={isEn ? 'Supplier Name' : 'Nombre del Proveedor'}
                  value={sampleName}
                  onChange={(e) => setSampleName(e.target.value)}
                  helper={isEn ? 'Validated with Zod before transaction commit.' : 'Validado con Zod antes de confirmar la transacción.'}
                />
                <Select
                  id="ds-priority"
                  label={isEn ? 'Ticket Priority' : 'Prioridad del Ticket'}
                  value={samplePriority}
                  onChange={(e) => setSamplePriority(e.target.value)}
                  options={[
                    { value: 'LOW', label: isEn ? 'Low' : 'Baja' },
                    { value: 'MEDIUM', label: isEn ? 'Medium' : 'Media' },
                    { value: 'HIGH', label: isEn ? 'High' : 'Alta' },
                    { value: 'URGENT', label: isEn ? 'Urgent' : 'Urgente' },
                  ]}
                />
                <Textarea
                  id="ds-notes"
                  label={isEn ? 'Diagnostic Notes' : 'Notas de Diagnóstico'}
                  placeholder={isEn ? 'Describe findings and replacement steps...' : 'Describe el diagnóstico y los pasos de reparación...'}
                />
              </CardBody>
              <CardFooter>
                <Button variant="primary" size="sm">
                  {isEn ? 'Save Draft' : 'Guardar Borrador'}
                </Button>
                <Button variant="ghost" size="sm">
                  {isEn ? 'Reset' : 'Restablecer'}
                </Button>
              </CardFooter>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{isEn ? 'Switches & Checkboxes' : 'Interruptores y Casillas'}</CardTitle>
                <CardDescription>
                  {isEn
                    ? 'Accessible 40px+ targets with native keyboard & indeterminate states.'
                    : 'Objetivos >=40px con soporte nativo de teclado y estado indeterminado.'}
                </CardDescription>
              </CardHeader>
              <CardBody>
                <div className={styles['stackSm']}>
                  <Switch
                    checked={autoDeductStock}
                    onChange={setAutoDeductStock}
                    label={isEn ? 'Auto-deduct template parts' : 'Descontar repuestos de plantilla'}
                    description={
                      isEn
                        ? 'Consumes inventory atomically when creating a ticket.'
                        : 'Consume inventario atómicamente al crear el ticket.'
                    }
                  />
                  <Switch
                    checked={notifyWhatsApp}
                    onChange={setNotifyWhatsApp}
                    label={isEn ? 'Send WhatsApp status summary' : 'Enviar resumen por WhatsApp'}
                    description={
                      isEn
                        ? 'Shares ticket status link when moving to Resolved.'
                        : 'Comparte enlace de seguimiento al pasar a Resuelto.'
                    }
                  />
                  <Checkbox
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                    label={isEn ? 'Require customer quote approval' : 'Requerir aprobación de presupuesto'}
                    description={
                      isEn
                        ? 'Pauses SLA timer until the quote is approved.'
                        : 'Pausa el SLA hasta recibir confirmación del cliente.'
                    }
                  />
                  <Checkbox
                    checked={partialSelection}
                    indeterminate={!partialSelection}
                    onChange={(e) => setPartialSelection(e.target.checked)}
                    label={isEn ? 'Select all pending workshop tickets' : 'Seleccionar todos los tickets pendientes'}
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{isEn ? 'Menus, Tooltips & Tabs' : 'Menús, Tooltips y Pestañas'}</CardTitle>
                <CardDescription>
                  {isEn
                    ? 'WAI-ARIA keyboard navigation with Escape dismissal and focus return.'
                    : 'Navegación WAI-ARIA por teclado con cierre Escape y retorno de foco.'}
                </CardDescription>
              </CardHeader>
              <CardBody>
                <div className={styles['stackSm']}>
                  <div className={styles['rowWrap']}>
                    <DropdownMenu
                      triggerLabel={isEn ? 'Ticket Actions' : 'Acciones'}
                      triggerIcon={<MoreHorizontal size={15} aria-hidden="true" />}
                      items={[
                        {
                          id: 'duplicate',
                          label: isEn ? 'Duplicate ticket' : 'Duplicar ticket',
                          icon: <Copy size={14} aria-hidden="true" />,
                          onSelect: () => setLastMenuAction(isEn ? 'Duplicated ticket' : 'Ticket duplicado'),
                        },
                        {
                          id: 'export',
                          label: isEn ? 'Download PDF' : 'Descargar PDF',
                          icon: <Download size={14} aria-hidden="true" />,
                          onSelect: () => setLastMenuAction(isEn ? 'PDF export queued' : 'Exportación PDF en cola'),
                        },
                        {
                          id: 'delete',
                          label: isEn ? 'Cancel ticket' : 'Cancelar ticket',
                          icon: <Trash2 size={14} aria-hidden="true" />,
                          variant: 'danger',
                          dividerBefore: true,
                          onSelect: () => setLastMenuAction(isEn ? 'Cancel dialog requested' : 'Cancelación solicitada'),
                        },
                      ]}
                    />

                    <Tooltip
                      content={
                        isEn
                          ? 'Tenant-isolated queries enforce strict row-level filtering.'
                          : 'Las consultas por taller garantizan aislamiento estricto de datos.'
                      }
                    >
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<HelpCircle size={15} aria-hidden="true" />}
                      >
                        {isEn ? 'Hover or focus me' : 'Pasa el cursor o enfoca'}
                      </Button>
                    </Tooltip>
                  </div>

                  {lastMenuAction && (
                    <p className={styles['helperReadout']} role="status">
                      {isEn ? 'Last action:' : 'Última acción:'} {lastMenuAction}
                    </p>
                  )}

                  <Tabs
                    variant="underline"
                    ariaLabel={isEn ? 'Ticket detail views' : 'Vistas de detalle'}
                    defaultValue="summary"
                    items={[
                      {
                        value: 'summary',
                        label: isEn ? 'Summary' : 'Resumen',
                        content: (
                          <p className={styles['tabDemoText']}>
                            {isEn
                              ? 'Hardware intake checklist, warranty status, and assigned bench technician.'
                              : 'Checklist de ingreso, estado de garantía y técnico asignado en banco.'}
                          </p>
                        ),
                      },
                      {
                        value: 'parts',
                        label: isEn ? 'Parts' : 'Repuestos',
                        badge: 3,
                        content: (
                          <p className={styles['tabDemoText']}>
                            {isEn
                              ? '3 allocated components linked atomically to inventory stock.'
                              : '3 componentes asignados con descuento atómico de inventario.'}
                          </p>
                        ),
                      },
                      {
                        value: 'history',
                        label: isEn ? 'Audit Log' : 'Historial',
                        badge: 8,
                        content: (
                          <p className={styles['tabDemoText']}>
                            {isEn
                              ? 'Chronological record of status changes, notes, and quote approvals.'
                              : 'Registro cronológico de cambios de estado, notas y aprobaciones.'}
                          </p>
                        ),
                      },
                    ]}
                  />
                </div>
              </CardBody>
            </Card>

            <EmptyState
              icon={<Package size={24} />}
              title={isEn ? 'No pending purchase orders' : 'Sin órdenes de compra pendientes'}
              description={
                isEn
                  ? 'Create a purchase order to replenish parts directly into your workshop inventory.'
                  : 'Registra una orden de compra para reabastecer repuestos directamente en el inventario del taller.'
              }
              action={
                <Button as={Link} href="/dashboard/parts/purchase-orders" variant="primary" size="sm">
                  {isEn ? 'Open Purchase Orders' : 'Ir a Órdenes de Compra'}
                </Button>
              }
            />
          </div>
        </section>

        <section id="data-grid" className={styles['section']}>
          <div className={styles['sectionHeader']}>
            <h2 className={styles['sectionTitle']}>
              {isEn ? '04. Tabular Data & Segmented Filters' : '04. Datos Tabulares y Filtros Segmentados'}
            </h2>
            <p className={styles['sectionDesc']}>
              {isEn
                ? 'Right-aligned numeric columns with tabular numerals and interactive WAI-ARIA filter tabs.'
                : 'Columnas numéricas alineadas a la derecha con cifras tabulares y pestañas segmentadas WAI-ARIA.'}
            </p>
          </div>

          <Tabs
            ariaLabel={isEn ? 'Ticket status filter' : 'Filtro de estado de tickets'}
            value={filter}
            onValueChange={(next) => setFilter(next as TicketFilter)}
            items={[
              { value: 'ALL', label: isEn ? 'All' : 'Todos', badge: SAMPLE_ROWS.length },
              { value: 'OPEN', label: isEn ? 'Open' : 'Abiertos', badge: 1 },
              { value: 'IN_PROGRESS', label: isEn ? 'In Progress' : 'En Progreso', badge: 1 },
              { value: 'RESOLVED', label: isEn ? 'Resolved' : 'Resueltos', badge: 1 },
            ]}
          />

          <div className={styles['tableWrapper']}>
            <table className={styles['table']}>
              <thead>
                <tr>
                  <th className={styles['th']}>{isEn ? 'Ticket' : 'Folio'}</th>
                  <th className={styles['th']}>{isEn ? 'Device' : 'Equipo'}</th>
                  <th className={styles['th']}>{isEn ? 'Technician' : 'Técnico'}</th>
                  <th className={styles['th']}>{isEn ? 'Status' : 'Estado'}</th>
                  <th className={`${styles['th']} ${styles['thRight']}`}>
                    {isEn ? 'Estimate' : 'Total'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, idx) => (
                  <tr
                    key={row.ticket}
                    className={idx === visibleRows.length - 1 ? styles['trLast'] : ''}
                  >
                    <td className={`${styles['td']} ${styles['tdMono']}`}>{row.ticket}</td>
                    <td className={styles['td']}>{row.device}</td>
                    <td className={styles['td']}>{row.technician}</td>
                    <td className={styles['td']}>
                      <StatusBadge status={row.status} locale={locale} size="sm" />
                    </td>
                    <td className={`${styles['td']} ${styles['tdRight']}`}>{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
