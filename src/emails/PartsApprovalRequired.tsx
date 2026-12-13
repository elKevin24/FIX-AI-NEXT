import { Button, Section, Text, Row, Column } from '@react-email/components';
import * as React from 'react';
import { EmailLayout } from './components/EmailLayout';
import { formatCurrency } from '@/lib/utils';
import { getEmailTranslator, type EmailLocale } from './i18n';

interface PartsApprovalRequiredEmailProps {
  customerName: string;
  ticketNumber: string;
  ticketTitle: string;
  partName: string;
  partSku?: string;
  quantity: number;
  priceAtProposal: number;
  total: number;
  ticketLink?: string;
  locale?: EmailLocale;
}


export const PartsApprovalRequiredEmail = ({
  customerName = 'Cliente',
  ticketNumber = '',
  ticketTitle = '',
  partName = 'Repuesto',
  partSku = '',
  quantity = 1,
  priceAtProposal = 0,
  total = 0,
  ticketLink = '#',
  locale = 'es',
}: PartsApprovalRequiredEmailProps) => {
  const tr = getEmailTranslator(locale);

  return (
    <EmailLayout
      previewText={tr('partsApproval.preview', { ticket: ticketNumber })}
      heading={tr('partsApproval.heading')}
    >
      <Text style={paragraph}>
        {tr('common.hello')} <strong>{customerName}</strong>,
      </Text>

      <Text style={paragraph}>
        {tr('partsApproval.intro', { ticket: ticketNumber, title: ticketTitle })}
      </Text>

      <Section style={infoBox}>
        <Row>
          <Column style={colLeft}>
            <Text style={label}>{tr('partsApproval.part')}</Text>
            <Text style={value}>{partName}</Text>
            {partSku ? <Text style={muted}>{partSku}</Text> : null}
          </Column>
          <Column style={colRight}>
            <Text style={label}>{tr('partsApproval.quantity')}</Text>
            <Text style={value}>{quantity} {tr('common.units')}</Text>
          </Column>
        </Row>
        <Row>
          <Column style={colLeft}>
            <Text style={label}>{tr('partsApproval.proposedPrice')}</Text>
            <Text style={value}>{formatCurrency(priceAtProposal)}</Text>
          </Column>
          <Column style={colRight}>
            <Text style={label}>{tr('partsApproval.total')}</Text>
            <Text style={value}>{formatCurrency(total)}</Text>
          </Column>
        </Row>
      </Section>

      <Text style={paragraph}>
        {tr('partsApproval.noChargeBefore')}
        <strong>{tr('partsApproval.noChargeStrong')}</strong>
        {tr('partsApproval.noChargeAfter')}
      </Text>

      <Section style={btnContainer}>
        <Button style={button} href={ticketLink}>
          {tr('common.viewTicket')}
        </Button>
      </Section>

      <Text style={muted}>
        {tr('partsApproval.ignore')}
      </Text>
    </EmailLayout>
  );
};

export default PartsApprovalRequiredEmail;

const paragraph = {
  fontSize: '16px',
  lineHeight: '26px',
  color: '#484848',
};

const infoBox = {
  backgroundColor: '#f4f7fb',
  borderRadius: '8px',
  padding: '16px 20px',
  margin: '16px 0',
};

const label = {
  fontSize: '12px',
  lineHeight: '16px',
  color: '#6b7280',
  textTransform: 'uppercase' as const,
  margin: '0 0 4px',
};

const value = {
  fontSize: '16px',
  lineHeight: '24px',
  color: '#111827',
  fontWeight: 600,
  margin: '0',
};

const muted = {
  fontSize: '13px',
  lineHeight: '20px',
  color: '#9ca3af',
  margin: '4px 0 0',
};

const colLeft = {
  textAlign: 'left' as const,
  width: '50%',
  paddingBottom: '12px',
};

const colRight = {
  textAlign: 'right' as const,
  width: '50%',
  paddingBottom: '12px',
};

const btnContainer = {
  textAlign: 'center' as const,
  margin: '24px 0',
};

const button = {
  backgroundColor: '#2563EB',
  color: '#ffffff',
  borderRadius: '6px',
  padding: '12px 24px',
  fontSize: '16px',
  fontWeight: 600,
  textDecoration: 'none',
};
