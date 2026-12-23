import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n';
import { EmptyState, ErrorBanner, Text, colors, radius, spacing, typography } from '../../ui';

interface Message {
  id: string;
  senderId: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}
interface Thread {
  canSend: boolean;
  messages: Message[];
}

const POLL_MS = 4000;

/** Messages about one booking, between its customer and worker. */
export default function Chat() {
  const { bookingId, name } = useLocalSearchParams<{ bookingId: string; name?: string }>();
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const key = ['chat', bookingId];
  const q = useQuery({ queryKey: key, queryFn: () => api<Thread>('GET', `/bookings/${bookingId}/messages`), refetchInterval: POLL_MS });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const newestFirst = useMemo(() => [...(q.data?.messages ?? [])].reverse(), [q.data]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      await api('POST', `/bookings/${bookingId}/messages`, { body: { body } });
      setText('');
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'common.somethingWrong');
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: name ?? t('booking.chat') }} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={90}>
        {q.isLoading ? (
          <ActivityIndicator style={{ marginTop: spacing.huge }} color={colors.primary} />
        ) : newestFirst.length === 0 ? (
          <View style={{ flex: 1 }}>
            <EmptyState icon="chatbubbles-outline" message={t(q.data ? 'chat.empty' : 'common.somethingWrong')} />
          </View>
        ) : (
          <FlatList
            inverted
            data={newestFirst}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
            renderItem={({ item: m }) => {
              const mine = m.senderId === user?.id;
              return (
                <View
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    backgroundColor: mine ? colors.primary : colors.surface,
                    borderRadius: radius.lg,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  }}
                >
                  <Text color={mine ? colors.onPrimary : colors.text}>{m.body}</Text>
                  <View style={{ flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', gap: 4 }}>
                    <Text variant="caption" color={mine ? colors.primarySoft : colors.textMuted}>
                      {new Date(m.createdAt).toLocaleTimeString(locale === 'ne' ? 'ne-NP' : 'en-GB', { hour: 'numeric', minute: '2-digit' })}
                    </Text>
                    {mine ? <Ionicons name={m.readAt ? 'checkmark-done' : 'checkmark'} size={14} color={colors.primarySoft} accessibilityLabel={t(m.readAt ? 'chat.read' : 'chat.sent')} /> : null}
                  </View>
                </View>
              );
            }}
          />
        )}
        <View style={{ padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
          <ErrorBanner message={error} />
          {q.data && !q.data.canSend ? (
            <Text color={colors.textMuted} style={{ textAlign: 'center' }}>
              {t('chat.closed')}
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('chat.placeholder')}
                placeholderTextColor={colors.textSubtle}
                accessibilityLabel={t('chat.placeholder')}
                multiline
                maxLength={2000}
                style={[typography.body, { flex: 1, maxHeight: 120, minHeight: 46, backgroundColor: colors.background, color: colors.text, borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }]}
              />
              <Pressable
                onPress={send}
                disabled={!text.trim() || sending}
                accessibilityRole="button"
                accessibilityLabel={t('chat.send')}
                style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.accent, opacity: !text.trim() || sending ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="send" size={20} color={colors.onAccent} />
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
