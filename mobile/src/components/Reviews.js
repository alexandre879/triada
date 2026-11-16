import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { useShop } from '../lib/shop';
import { C, F, R } from '../lib/theme';
import Icon from './Icon';
import { StarInput, Stars } from './Stars';
import { Alert, Button, Caps, H, T } from './ui';

/** Product screen: rating summary, reviews from verified buyers, and the form for customers who received the item. */
export default function Reviews({ productId }) {
  const { t, L, lang } = useLang();
  const { customer } = useAuth();
  const { config } = useShop();
  const [data, setData] = useState(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [state, setState] = useState('');

  useEffect(() => {
    let alive = true;
    api.reviews(productId).then(d => {
      if (!alive) return;
      setData(d);
      setRating(d.mine?.review?.rating || 0);
      setText(d.mine?.review?.text || '');
    }).catch(() => alive && setData({ summary: { count: 0 }, reviews: [] }));
    return () => { alive = false; };
  }, [productId, customer?.phone]);

  if (!data) return null;
  const { summary } = data;
  const mine = data.mine?.review;

  const save = async () => {
    if (!rating) { setState('need'); return; }
    setState('saving');
    try {
      const res = await api.postReview(productId, { rating, text: text.trim(), lang });
      setData(d => ({ ...d, summary: res.summary, mine: { eligible: true, review: res.review },
        reviews: [res.review, ...d.reviews.filter(r => r.id !== res.review.id)] }));
      setState('saved');
    } catch (err) {
      setState(err instanceof ApiError && err.code === 'rate_limited' ? 'rate' : 'error');
    }
  };

  return (
    <View style={st.wrap}>
      <H size={22}>{t('rev_title')}</H>
      {summary.count ? (
        <View style={st.summary}>
          <T style={{ fontFamily: F.price, fontSize: 44, lineHeight: 48, color: C.gold2 }}>{summary.avg.toFixed(1)}</T>
          <View style={{ gap: 4 }}><Stars value={summary.avg} size={18} /><T muted size={13}>{t('rev_count', summary.count)}</T></View>
        </View>
      ) : <T muted>{t('rev_none')}</T>}

      {!customer ? (
        <View style={st.box}>
          <T muted size={13.5}>{t('rev_signin_text')}</T>
          <Button title={t('sign_in')} icon="phone" variant="outline" small onPress={() => router.push('/signin')} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : data.mine?.eligible ? (
        <View style={st.box}>
          <Caps size={13} color={C.ink}>{mine ? t('rev_edit') : t('rev_write')}</Caps>
          <StarInput value={rating} onChange={n => { setRating(n); setState(''); }} label={t('rev_your_rating')} />
          <TextInput value={text} onChangeText={v => { setText(v); setState(''); }} placeholder={t('rev_text_ph')} placeholderTextColor={C.faint}
            multiline maxLength={1000} style={st.input} selectionColor={C.gold} />
          {state === 'need' ? <T size={13} color={C.err}>{t('rev_need_rating')}</T> : null}
          {state === 'error' ? <Alert>{t('err_server')}</Alert> : null}
          {state === 'rate' ? <Alert>{t('err_rate')}</Alert> : null}
          {state === 'saved' ? <Alert tone="ok">{t('rev_thanks')}</Alert> : null}
          <Button title={mine ? t('rev_update') : t('rev_publish')} small onPress={save} loading={state === 'saving'} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : (
        <View style={st.note}><Icon name="shield" size={16} color={C.muted} /><T muted size={13} style={{ flex: 1 }}>{t('rev_only_buyers')}</T></View>
      )}

      {data.reviews.map(r => (
        <View key={r.id} style={st.review}>
          <View style={st.head}>
            <Stars value={r.rating} size={13} />
            <Caps size={12.5} color={C.ink} spacing={0.3}>{r.author || t('rev_buyer')}</Caps>
          </View>
          <View style={st.head}><Icon name="check" size={13} color={C.ok} /><T size={12} color={C.ok}>{t('rev_verified')}</T>
            {r.color && config.colors[r.color] ? <T muted size={12}> · {t('rev_bought', L(config.colors[r.color]))}</T> : null}</View>
          {r.text ? <T size={14} color={C.ink2}>{r.text}</T> : null}
          {r.reply ? <View style={st.reply}><Caps size={11} color={C.gold}>{t('rev_reply')}</Caps><T size={13.5} color={C.ink2}>{r.reply}</T></View> : null}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 14, paddingTop: 22, marginTop: 10, borderTopWidth: 1, borderTopColor: C.line },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  box: { gap: 12, padding: 16, borderRadius: R.md, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  input: { minHeight: 90, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg2, color: C.ink, fontFamily: F.body, fontSize: 15, textAlignVertical: 'top' },
  review: { gap: 8, padding: 16, borderRadius: R.md, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  reply: { gap: 4, padding: 12, borderLeftWidth: 2, borderLeftColor: C.gold, backgroundColor: 'rgba(214,179,123,0.06)', borderRadius: 10 }
});
