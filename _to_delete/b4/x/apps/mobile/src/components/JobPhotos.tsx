import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PHOTO_TAGS, type JobDetail, type JobPhoto, type PhotoTag } from '@gng/shared';
import { FormModal } from '@/components/FormModal';
import { Button, SectionTitle, Segmented } from '@/components/ui';
import { api, fileUrl } from '@/lib/api';
import type { TKey } from '@/lib/i18n';
import { pickPhoto } from '@/lib/photos';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';

const TAG_KEY: Record<PhotoTag, TKey> = { before: 'photoBefore', damage: 'photoDamage', after: 'photoAfter' };
const TAG_COLOR: Record<PhotoTag, string> = { before: colors.blue, damage: colors.red, after: colors.green };

/** Before / damage / after photos on the job card. Photos can be added even after billing (delivery photos). */
export function JobPhotos({ job, onChanged, onError }: { job: JobDetail; onChanged: () => void; onError: (msg: string | null) => void }) {
  const { t } = useSession();
  const insets = useSafeAreaInsets();
  const [askOpen, setAskOpen] = useState(false);
  const defaultTag: PhotoTag = job.status === 'received' ? 'before' : ['ready', 'billed', 'closed'].includes(job.status) ? 'after' : 'damage';
  const [tag, setTag] = useState<PhotoTag>(defaultTag);
  const [uploading, setUploading] = useState(0);
  const [viewing, setViewing] = useState<JobPhoto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const add = async (source: 'camera' | 'gallery') => {
    setAskOpen(false);
    const uri = await pickPhoto(source);
    if (!uri) return;
    setUploading((n) => n + 1);
    onError(null);
    try {
      await api.uploadJobPhoto(job.id, uri, tag);
      onChanged();
    } catch (e) {
      onError(errorText(e, t));
    } finally {
      setUploading((n) => n - 1);
    }
  };

  const remove = (p: JobPhoto) =>
    Alert.alert(t('deletePhoto'), '', [
      { text: '✕', style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await api.deleteJobPhoto(job.id, p.id);
            setViewing(null);
            onChanged();
          } catch (e) {
            onError(errorText(e, t));
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);

  return (
    <>
      <SectionTitle
        right={
          <Button
            title={t('add')}
            icon="camera-outline"
            variant="ghost"
            compact
            onPress={() => {
              setTag(defaultTag);
              setAskOpen(true);
            }}
          />
        }
      >
        {t('photos')}
      </SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        {job.photos.map((p) => (
          <Pressable key={p.id} onPress={() => setViewing(p)} style={styles.thumb} accessibilityLabel={t(TAG_KEY[p.tag])}>
            <Image source={{ uri: fileUrl(p.url) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={[styles.tag, { backgroundColor: TAG_COLOR[p.tag] }]}>
              <Text style={styles.tagText}>{t(TAG_KEY[p.tag])}</Text>
            </View>
          </Pressable>
        ))}
        {Array.from({ length: uploading }).map((_, i) => (
          <View key={`up${i}`} style={[styles.thumb, styles.addTile]}>
            <ActivityIndicator color={colors.navy} />
            <Text style={styles.addText}>{t('uploading')}</Text>
          </View>
        ))}
        <Pressable
          onPress={() => {
            setTag(defaultTag);
            setAskOpen(true);
          }}
          style={[styles.thumb, styles.addTile]}
        >
          <Ionicons name="camera" size={28} color={colors.textSoft} />
          <Text style={styles.addText}>{t('addPhoto')}</Text>
        </Pressable>
      </ScrollView>

      <FormModal visible={askOpen} title={t('addPhoto')} onClose={() => setAskOpen(false)}>
        <Text style={styles.q}>{t('photoKindQ')}</Text>
        <Segmented<PhotoTag> value={tag} onChange={setTag} options={PHOTO_TAGS.map((x) => ({ value: x, label: t(TAG_KEY[x]) }))} />
        <View style={{ flexDirection: 'row', gap: space.md }}>
          <Button title={t('camera2')} icon="camera" variant="accent" onPress={() => void add('camera')} style={{ flex: 1 }} />
          <Button title={t('gallery')} icon="images" variant="ghost" onPress={() => void add('gallery')} style={{ flex: 1 }} />
        </View>
      </FormModal>

      <Modal visible={!!viewing} animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent navigationBarTranslucent>
        <View style={styles.viewer}>
          {viewing ? <Image source={{ uri: fileUrl(viewing.url) }} style={{ flex: 1 }} resizeMode="contain" /> : null}
          <View style={[styles.viewerBar, { paddingTop: insets.top + space.sm }]}>
            <Pressable onPress={() => setViewing(null)} hitSlop={12} style={styles.viewerBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={28} color={colors.white} />
            </Pressable>
            {viewing ? (
              <View style={[styles.tag, { position: 'relative', left: 0, bottom: 0, backgroundColor: TAG_COLOR[viewing.tag] }]}>
                <Text style={styles.tagText}>{t(TAG_KEY[viewing.tag])}</Text>
              </View>
            ) : null}
            <Pressable onPress={() => viewing && remove(viewing)} hitSlop={12} style={styles.viewerBtn} disabled={deleting} accessibilityLabel={t('deletePhoto')}>
              {deleting ? <ActivityIndicator color={colors.white} /> : <Ionicons name="trash" size={24} color={colors.white} />}
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 104, height: 104, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.border },
  addTile: { backgroundColor: colors.white, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 4 },
  addText: { fontSize: type.small, fontWeight: '700', color: colors.textSoft, textAlign: 'center' },
  tag: { position: 'absolute', left: 6, bottom: 6, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  tagText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  q: { fontSize: type.body, color: colors.textSoft },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  viewerBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
});
