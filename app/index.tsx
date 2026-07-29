// app/index.tsx
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { supabase } from '../lib/supabase';

// ---------- LighthousePaper-style tokens ----------
// Replace with your real token values if they differ from these.
const PAPER = {
  bg: '#F7F3EA',
  ink: '#232019',
  inkSoft: '#5C5648',
  line: '#D8D0BC',
  accent: '#8A6D3B',
  card: '#FFFDF7',
};
const FONT_SERIF = 'Newsreader';

type ContextTag = 'home' | 'commuting' | 'coffee' | 'reading' | 'music' | 'outside';

const CONTEXTS: { tag: ContextTag; label: string }[] = [
  { tag: 'home', label: 'Home' },
  { tag: 'commuting', label: 'Commuting' },
  { tag: 'coffee', label: 'Coffee' },
  { tag: 'reading', label: 'Reading' },
  { tag: 'music', label: 'Music' },
  { tag: 'outside', label: 'Outside' },
];

type Prompt = {
  id: string;
  text: string;
  context_tag: ContextTag | 'wildcard';
  tone_tag: string | null;
  times_shown: number;
  times_used: number;
};

const USER_ID = 'me';

export default function PromptScreen() {
  const [selectedContext, setSelectedContext] = useState<ContextTag | null>(null);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(false);
  const [streak, setStreak] = useState<number>(0);
  const [celebrating, setCelebrating] = useState(false);
  const [celebrationStreak, setCelebrationStreak] = useState<number>(0);
  const [wildcard, setWildcard] = useState<Prompt | null>(null);
  const [wildcardDone, setWildcardDone] = useState(false);

  useEffect(() => {
    loadStreak();
    loadTodayWildcard();
  }, []);

  async function loadStreak() {
    const { data, error } = await supabase
      .from('streaks')
      .select('current_streak')
      .eq('user_id', USER_ID)
      .single();
    if (!error && data) setStreak(data.current_streak);
  }

  async function loadTodayWildcard() {
    const today = new Date().toISOString().slice(0, 10);

    const { data: existing } = await supabase
      .from('daily_wildcard')
      .select('prompt_id')
      .eq('date', today)
      .single();

    if (existing?.prompt_id) {
      const { data: p } = await supabase
        .from('prompts')
        .select('*')
        .eq('id', existing.prompt_id)
        .single();
      if (p) setWildcard(p as Prompt);
      checkWildcardUsedToday(existing.prompt_id, today);
      return;
    }

    const { data: pool } = await supabase
      .from('prompts')
      .select('*')
      .eq('context_tag', 'wildcard')
      .eq('active', true);
    if (!pool || pool.length === 0) return;

    const chosen = pickThree(pool as Prompt[])[0];
    setWildcard(chosen);

    await supabase.from('daily_wildcard').insert({ date: today, prompt_id: chosen.id });
    await supabase.from('user_events').insert({
      user_id: USER_ID,
      context_tag: 'wildcard',
      prompt_id: chosen.id,
      action: 'shown',
    });
    await supabase
      .from('prompts')
      .update({ times_shown: chosen.times_shown + 1 })
      .eq('id', chosen.id);
  }

  async function checkWildcardUsedToday(promptId: string, today: string) {
    const { data } = await supabase
      .from('user_events')
      .select('id')
      .eq('prompt_id', promptId)
      .eq('action', 'used')
      .gte('created_at', `${today}T00:00:00`)
      .limit(1);
    if (data && data.length > 0) setWildcardDone(true);
  }

  async function markWildcardUsed() {
    if (!wildcard) return;
    await supabase.from('user_events').insert({
      user_id: USER_ID,
      context_tag: 'wildcard',
      prompt_id: wildcard.id,
      action: 'used',
    });
    await supabase
      .from('prompts')
      .update({ times_used: wildcard.times_used + 1 })
      .eq('id', wildcard.id);
    setWildcardDone(true);
    const newStreak = await bumpStreak();
    triggerCelebration(newStreak);
  }

  function pickThree(all: Prompt[]): Prompt[] {
    const scored = all.map((p) => {
      const useRate = p.times_shown === 0 ? 0.5 : p.times_used / p.times_shown;
      const explorationBonus = p.times_shown < 3 ? 0.3 : 0;
      const jitter = Math.random() * 0.25;
      return { p, score: useRate + explorationBonus + jitter };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map((s) => s.p);
  }

  const selectContext = useCallback(async (tag: ContextTag) => {
    setSelectedContext(tag);
    setLoading(true);
    const { data, error } = await supabase
      .from('prompts')
      .select('*')
      .eq('context_tag', tag)
      .eq('active', true);

    if (error || !data) {
      setLoading(false);
      return;
    }

    const chosen = pickThree(data as Prompt[]);
    setPrompts(chosen);
    setLoading(false);

    for (const p of chosen) {
      await supabase.from('user_events').insert({
        user_id: USER_ID,
        context_tag: tag,
        prompt_id: p.id,
        action: 'shown',
      });
      await supabase
        .from('prompts')
        .update({ times_shown: p.times_shown + 1 })
        .eq('id', p.id);
    }
  }, []);

  async function markUsed(p: Prompt) {
    await supabase.from('user_events').insert({
      user_id: USER_ID,
      context_tag: p.context_tag,
      prompt_id: p.id,
      action: 'used',
    });
    await supabase
      .from('prompts')
      .update({ times_used: p.times_used + 1 })
      .eq('id', p.id);

    const newStreak = await bumpStreak();
    triggerCelebration(newStreak);
  }

  function triggerCelebration(newStreak: number) {
    setCelebrationStreak(newStreak);
    setCelebrating(true);
    setTimeout(() => {
      setCelebrating(false);
      resetToContextPicker();
    }, 1600);
  }

  async function markSkipped(p: Prompt) {
    await supabase.from('user_events').insert({
      user_id: USER_ID,
      context_tag: p.context_tag,
      prompt_id: p.id,
      action: 'skipped',
    });
    if (!selectedContext) return;
    const { data } = await supabase
      .from('prompts')
      .select('*')
      .eq('context_tag', selectedContext)
      .eq('active', true);
    if (!data) return;
    const remaining = (data as Prompt[]).filter(
      (candidate) => !prompts.some((shown) => shown.id === candidate.id)
    );
    const replacement = pickThree(remaining)[0];
    if (replacement) {
      setPrompts((prev) => prev.map((item) => (item.id === p.id ? replacement : item)));
    }
  }

  async function bumpStreak(): Promise<number> {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await supabase
      .from('streaks')
      .select('current_streak, longest_streak, last_active_date')
      .eq('user_id', USER_ID)
      .single();

    if (!data) return streak;

    if (data.last_active_date === today) {
      return data.current_streak;
    }

    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const isConsecutive = data.last_active_date === yesterday;
    const newStreak = isConsecutive ? data.current_streak + 1 : 1;
    const newLongest = Math.max(newStreak, data.longest_streak);

    await supabase
      .from('streaks')
      .update({
        current_streak: newStreak,
        longest_streak: newLongest,
        last_active_date: today,
      })
      .eq('user_id', USER_ID);

    setStreak(newStreak);
    return newStreak;
  }

  function resetToContextPicker() {
    setSelectedContext(null);
    setPrompts([]);
  }

  if (celebrating) {
    return (
      <View style={[styles.screen, styles.celebrationScreen]}>
        <Text style={styles.celebrationStreakNumber}>{celebrationStreak}</Text>
        <Text style={styles.celebrationLabel}>
          {celebrationStreak === 1 ? 'day streak started' : 'day streak'}
        </Text>
        <Text style={styles.celebrationSub}>Nice. Go make something.</Text>
      </View>
    );
  }

  if (!selectedContext) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.centerContent}>
        <Text style={styles.streakLabel}>
          {streak > 0 ? `${streak} day streak` : 'Start your streak today'}
        </Text>

        {wildcard && (
          <View style={styles.wildcardCard}>
            <Text style={styles.wildcardLabel}>TODAY'S STORY SPARK — ONE TAKE</Text>
            <Text style={styles.wildcardText}>{wildcard.text}</Text>
            {wildcardDone ? (
              <Text style={styles.wildcardDoneText}>✓ posted today</Text>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.wildcardButton, pressed && styles.pressed]}
                onPress={markWildcardUsed}
              >
                <Text style={styles.wildcardButtonText}>Used this</Text>
              </Pressable>
            )}
          </View>
        )}

        <Text style={styles.title}>Where are you?</Text>
        <View style={styles.grid}>
          {CONTEXTS.map((c) => (
            <Pressable
              key={c.tag}
              style={({ pressed }) => [styles.contextButton, pressed && styles.pressed]}
              onPress={() => selectContext(c.tag)}
            >
              <Text style={styles.contextLabel}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.centerContent}>
      <Pressable onPress={resetToContextPicker} style={styles.backLink}>
        <Text style={styles.backLinkText}>← back</Text>
      </Pressable>

      {loading ? (
        <ActivityIndicator color={PAPER.accent} size="large" />
      ) : (
        prompts.map((p) => (
          <View key={p.id} style={styles.card}>
            <Text style={styles.promptText}>{p.text}</Text>
            <View style={styles.cardActions}>
              <Pressable
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                onPress={() => markUsed(p)}
              >
                <Text style={styles.actionUsed}>Used this</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
                onPress={() => markSkipped(p)}
              >
                <Text style={styles.actionSkip}>Skip</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PAPER.bg,
  },
  centerContent: {
    padding: 24,
    paddingTop: 64,
    alignItems: 'center',
  },
  streakLabel: {
    fontFamily: FONT_SERIF,
    fontSize: 14,
    color: PAPER.inkSoft,
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: FONT_SERIF,
    fontSize: 32,
    color: PAPER.ink,
    marginBottom: 32,
  },
  grid: {
    width: '100%',
    gap: 12,
  },
  wildcardCard: {
    width: '100%',
    backgroundColor: PAPER.card,
    borderWidth: 1,
    borderColor: PAPER.accent,
    borderRadius: 4,
    padding: 18,
    marginBottom: 28,
  },
  wildcardLabel: {
    fontFamily: FONT_SERIF,
    fontSize: 11,
    color: PAPER.accent,
    letterSpacing: 1,
    marginBottom: 8,
    fontWeight: '600',
  },
  wildcardText: {
    fontFamily: FONT_SERIF,
    fontSize: 17,
    lineHeight: 24,
    color: PAPER.ink,
    marginBottom: 14,
  },
  wildcardButton: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: PAPER.accent,
    borderRadius: 4,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  wildcardButtonText: {
    fontFamily: FONT_SERIF,
    fontSize: 14,
    color: PAPER.accent,
    fontWeight: '600',
  },
  wildcardDoneText: {
    fontFamily: FONT_SERIF,
    fontSize: 14,
    color: PAPER.inkSoft,
  },
  contextButton: {
    borderWidth: 1,
    borderColor: PAPER.line,
    backgroundColor: PAPER.card,
    borderRadius: 4,
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.6,
  },
  contextLabel: {
    fontFamily: FONT_SERIF,
    fontSize: 18,
    color: PAPER.ink,
  },
  backLink: {
    alignSelf: 'flex-start',
    marginBottom: 24,
  },
  backLinkText: {
    fontFamily: FONT_SERIF,
    fontSize: 14,
    color: PAPER.inkSoft,
  },
  card: {
    width: '100%',
    backgroundColor: PAPER.card,
    borderWidth: 1,
    borderColor: PAPER.line,
    borderRadius: 4,
    padding: 20,
    marginBottom: 16,
  },
  promptText: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    lineHeight: 28,
    color: PAPER.ink,
    marginBottom: 16,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  actionButton: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  actionUsed: {
    fontFamily: FONT_SERIF,
    fontSize: 15,
    color: PAPER.accent,
    fontWeight: '600',
  },
  actionSkip: {
    fontFamily: FONT_SERIF,
    fontSize: 15,
    color: PAPER.inkSoft,
  },
  celebrationScreen: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  celebrationStreakNumber: {
    fontFamily: FONT_SERIF,
    fontSize: 72,
    color: PAPER.accent,
    fontWeight: '600',
  },
  celebrationLabel: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    color: PAPER.ink,
    marginTop: 4,
  },
  celebrationSub: {
    fontFamily: FONT_SERIF,
    fontSize: 14,
    color: PAPER.inkSoft,
    marginTop: 16,
    letterSpacing: 0.3,
  },
});
