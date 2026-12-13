import { Button, Section, Text, Row, Column } from '@react-email/components';
import * as React from 'react';
import { EmailLayout } from './components/EmailLayout';
import { getEmailTranslator, type EmailLocale } from './i18n';

interface TechnicianAssignedEmailProps {
  technicianName: string;
  ticketKey?: string;
  ticketNumber?: string;
  ticketTitle: string;
  assignedBy: string;
  ticketLink: string;
  locale?: EmailLocale;
}

export const TechnicianAssignedEmail = ({
  technicianName = 'Técnico',
  ticketKey = undefined,
  ticketNumber = 'TICK-0000',
  ticketTitle = 'Servicio',
  assignedBy = 'Admin',
  ticketLink = '#',
  locale = 'es',
}: TechnicianAssignedEmailProps) => {
  const tr = getEmailTranslator(locale);
  const ticketRef = ticketKey || ticketNumber;

  return (
    <EmailLayout
      previewText={tr('technicianAssigned.preview', { ticket: ticketRef })}
      heading={tr('technicianAssigned.heading')}
      showDashboardLink={true}
    >
      <Text style={paragraph}>
        {tr('common.hello')} <strong>{technicianName}</strong>,
      </Text>
      <Text style={paragraph}>
        {tr('technicianAssigned.body', { assignedBy })}
      </Text>

      <Section style={infoBox}>
        <Row>
          <Column>
            <Text style={label}>{tr('technicianAssigned.ticketNumber')}</Text>
            <Text style={value}>#{ticketRef}</Text>
          </Column>
        </Row>
        <Row style={{ marginTop: '16px' }}>
             <Column>
                <Text style={label}>{tr('technicianAssigned.problem')}</Text>
                <Text style={value}>{ticketTitle}</Text>
             </Column>
        </Row>
      </Section>

      <Section style={btnContainer}>
        <Button style={button} href={ticketLink}>
          {tr('technicianAssigned.button')}
        </Button>
      </Section>
    </EmailLayout>
  );
};

export default TechnicianAssignedEmail;

const paragraph = {
  fontSize: '16px',
  lineHeight: '26px',
  color: '#484848',
};

const infoBox = {
  backgroundColor: '#f8fafc',
  borderRadius: '8px',
  padding: '16px',
  margin: '24px 0',
  border: '1px solid #e2e8f0',
};

const label = {
  color: '#64748b',
  fontSize: '12px',
  textTransform: 'uppercase' as const,
  fontWeight: 'bold',
  marginBottom: '4px',
};

const value = {
  color: '#1e293b',
  fontSize: '16px',
  fontWeight: '500',
  margin: '0',
};

const btnContainer = {
  textAlign: 'center' as const,
  margin: '32px 0',
};

const button = {
  backgroundColor: '#0F172A', // Darker for internal
  borderRadius: '6px',
  color: '#fff',
  fontSize: '16px',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'block',
  padding: '12px 24px',
};
