import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Image, StyleSheet, Text } from 'react-native';

import { GlassCard } from '@/components/GlassCard';
import { ScreenShell } from '@/components/ScreenShell';
import { SkeletonBlock } from '@/components/SkeletonBlock';
import { StatusPill } from '@/components/StatusPill';
import { ckcApi } from '@/services/apiClient';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDateShort } from '@/utils/format';

export default function ArticleDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { palette } = useTheme();

  const query = useQuery({
    queryKey: ['blog-article', slug],
    enabled: Boolean(slug),
    queryFn: () => ckcApi.getBlogArticle(slug!),
  });

  const article = query.data?.article;

  return (
    <ScreenShell showBack title={article?.title ?? 'CKC Journal'}>
      {query.isLoading ? (
        <SkeletonBlock height={240} />
      ) : !article ? (
        <GlassCard>
          <Text style={[styles.body, { color: palette.textMuted }]}>
            Article not found.
          </Text>
        </GlassCard>
      ) : (
        <GlassCard goldBorder style={styles.card}>
          {article.coverImageUrl ? (
            <Image
              source={{ uri: article.coverImageUrl }}
              style={styles.cover}
              resizeMode="cover"
            />
          ) : null}
          {article.category ? <StatusPill label={article.category} /> : null}
          <Text style={[styles.title, { color: palette.text }]}>{article.title}</Text>
          <Text style={[styles.meta, { color: palette.gold }]}>
            {article.authorName || 'Chess Knight Club'} •{' '}
            {formatDateShort(article.publishedAtIso)}
          </Text>
          <Text style={[styles.body, { color: palette.text }]}>{article.content}</Text>
        </GlassCard>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  cover: { width: '100%', height: 196, borderRadius: 16 },
  title: { fontSize: 21, fontWeight: '800', lineHeight: 28 },
  meta: { fontSize: 12.5, fontWeight: '700' },
  body: { fontSize: 14.5, lineHeight: 22 },
});
