import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useI18n } from '../lib/i18n';
import type { WorkerSelf } from '../lib/queries';
import { Card, Row, Text, colors, spacing } from './index';

const COPY = {
  NOT_SUBMITTED: {
    icon: 'document-text-outline',
    tone: colors.primary,
    en: ['Get verified to start receiving jobs', 'Add your skills and upload your citizenship or ID. Our team checks it, usually within a day.'],
    ne: ['काम पाउन प्रमाणित हुनुहोस्', 'आफ्नो सीप थप्नुहोस् र नागरिकता वा परिचयपत्र अपलोड गर्नुहोस्। हाम्रो टोलीले प्रायः एक दिनभित्र जाँच गर्छ।'],
  },
  PENDING: {
    icon: 'hourglass-outline',
    tone: colors.warningText,
    en: ['Verification in review', "We're checking your documents. You'll get a notification when it's done."],
    ne: ['प्रमाणीकरण जाँच हुँदैछ', 'हामी तपाईंका कागजात जाँच गर्दैछौं। सकिएपछि सूचना आउनेछ।'],
  },
  NEEDS_INFO: {
    icon: 'alert-circle-outline',
    tone: colors.warningText,
    en: ['More information needed', 'Please check the note from our team and upload the missing documents.'],
    ne: ['थप जानकारी चाहिन्छ', 'हाम्रो टोलीको टिप्पणी हेरी नपुगेका कागजात अपलोड गर्नुहोस्।'],
  },
  REJECTED: {
    icon: 'close-circle-outline',
    tone: colors.dangerText,
    en: ['Verification not approved', 'Contact support if you think this is a mistake.'],
    ne: ['प्रमाणीकरण स्वीकृत भएन', 'यो गल्ती हो भन्ने लागे सहायतामा सम्पर्क गर्नुहोस्।'],
  },
  APPROVED: {
    icon: 'checkmark-circle-outline',
    tone: colors.successText,
    en: ['Verified', ''],
    ne: ['प्रमाणित', ''],
  },
} as const;

/** Tells an unverified worker where they stand. Onboarding forms come with the designs. */
export function VerificationStatusCard({ profile }: { profile: WorkerSelf }) {
  const { locale } = useI18n();
  const c = COPY[profile.verificationStatus];
  const [title, body] = c[locale];
  const note = profile.documents.find((d) => d.reviewNote)?.reviewNote;
  return (
    <Card style={{ gap: spacing.sm, borderLeftWidth: 4, borderLeftColor: c.tone }}>
      <Row gap={spacing.sm}>
        <Ionicons name={c.icon} size={22} color={c.tone} />
        <Text variant="h3" color={c.tone} style={{ flex: 1 }}>
          {title}
        </Text>
      </Row>
      {body ? <Text color={colors.textMuted}>{body}</Text> : null}
      {note ? (
        <View style={{ backgroundColor: colors.surfaceMuted, padding: spacing.md, borderRadius: 8 }}>
          <Text variant="caption">{note}</Text>
        </View>
      ) : null}
    </Card>
  );
}
