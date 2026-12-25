import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SpringButton } from '@/components/SpringButton';
import { StatusPill } from '@/components/StatusPill';
import { connectEnterpriseApi } from '@/services/connectEnterpriseApi';
import { useTheme } from '@/theme/ThemeProvider';

export default function StaffAiAssistantScreen() {
  const { palette } = useTheme();
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [modelId, setModelId] = useState('');
  const [translated, setTranslated] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAsk = async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await connectEnterpriseApi.askAi(prompt.trim());
      setReply(res.reply);
      setModelId(res.modelId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell showBack title="AI Staff Assistant" subtitle="Amazon Bedrock, Translate & Polly">
      <GlassCard goldBorder style={styles.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Ask CKC Assistant</Text>
          <StatusPill label="Read-Only Safe" tone="success" />
        </View>
        <FormField
          label="Question or Summary Request"
          multiline
          value={prompt}
          onChangeText={setPrompt}
          placeholder="Draft a tournament reporting announcement or summarize support steps..."
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <SpringButton title="Ask Bedrock AI" loading={loading} onPress={() => void handleAsk()} />
          <SpringButton
            title="Translate to Hindi"
            variant="outline"
            disabled={!prompt.trim()}
            onPress={async () => {
              setError('');
              try {
                const res = await connectEnterpriseApi.translateText(prompt.trim(), 'hi');
                setTranslated(res.translatedText);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Translate error');
              }
            }}
          />
        </View>
        {error ? <Text style={[styles.err, { color: palette.danger }]}>{error}</Text> : null}
      </GlassCard>

      {reply ? (
        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Response ({modelId})</Text>
          <Text style={[styles.body, { color: palette.text }]}>{reply}</Text>
        </GlassCard>
      ) : null}

      {translated ? (
        <GlassCard style={styles.card}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Hindi Translation</Text>
          <Text style={[styles.body, { color: palette.text }]}>{translated}</Text>
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 14 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 20 },
  err: { fontSize: 12, marginTop: 8 },
});
