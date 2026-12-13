import { Button, Link, Section, Text } from '@react-email/components';
import * as React from 'react';
import { EmailLayout } from './components/EmailLayout';
import { getEmailTranslator, type EmailLocale } from './i18n';

interface VerifyEmailProps {
  verifyLink: string;
  userEmail: string;
  locale?: EmailLocale;
}

export const VerifyEmail = ({
  verifyLink,
  userEmail,
  locale = 'es',
}: VerifyEmailProps) => {
  const tr = getEmailTranslator(locale);

  return (
    <EmailLayout
      previewText={tr('verifyEmail.preview')}
      heading={tr('verifyEmail.heading')}
    >
      <Text style={paragraph}>
        {tr('common.hello')} <strong>{userEmail}</strong>,
      </Text>
      <Text style={paragraph}>{tr('verifyEmail.body')}</Text>

      <Section style={btnContainer}>
        <Button style={button} href={verifyLink}>
          {tr('verifyEmail.button')}
        </Button>
      </Section>

      <Text style={paragraph}>{tr('verifyEmail.linkFallback')}</Text>
      <Text style={paragraph}>
        <Link href={verifyLink} style={link}>
          {verifyLink}
        </Link>
      </Text>

      <Text style={muted}>
        {tr('verifyEmail.expiry')}
        <br />
        {tr('verifyEmail.ignore')}
      </Text>
    </EmailLayout>
  );
};

export default VerifyEmail;

const paragraph = {
  fontSize: '16px',
  lineHeight: '26px',
  color: '#484848',
};

const btnContainer = {
  textAlign: 'center' as const,
  margin: '32px 0',
};

const button = {
  backgroundColor: '#0F172A',
  borderRadius: '6px',
  color: '#fff',
  fontSize: '16px',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'block',
  padding: '12px 24px',
};

const link = {
  color: '#5469d4',
  textDecoration: 'underline',
  wordBreak: 'break-all' as const,
};

const muted = {
  fontSize: '13px',
  lineHeight: '20px',
  color: '#64748b',
  marginTop: '24px',
};
