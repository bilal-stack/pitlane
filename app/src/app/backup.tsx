import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  backupFileName, contentsText, describeBackup, isBackupKey, makeBackup, parseBackup, restorePlan, type Backup,
} from '../backup/backup';
import { useConnection } from '../state/connection';
import { useReloadData } from '../state/dataRoot';
import { Button, Card, Notice, Screen, T } from '../ui/components';
import { pickTextFile } from '../ui/pickTextFile';
import { shareFile } from '../ui/shareFile';
import { C } from '../ui/theme';

const when = (ms: number) => new Date(ms).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });

async function readAll() {
  const keys = (await AsyncStorage.getAllKeys()).filter(isBackupKey);
  return AsyncStorage.multiGet(keys);
}

/** Everything in one file, to keep somewhere safe or move to a new phone, and back again. */
export default function BackupScreen() {
  const { status, reconnecting, disconnect } = useConnection();
  const reload = useReloadData();
  const [busy, setBusy] = useState<'save' | 'pick' | 'restore' | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null);
  const [pending, setPending] = useState<{ backup: Backup; current: string } | null>(null);
  // Also while it is about to reconnect by itself.
  const connected = status === 'connected' || status === 'connecting' || reconnecting != null;

  const save = async () => {
    setBusy('save');
    setMessage(null);
    try {
      const b = makeBackup(await readAll(), Date.now());
      await shareFile(backupFileName(b.createdAt), JSON.stringify(b), 'json');
      setMessage({ tone: 'info', text: `Backup made: ${contentsText(describeBackup(b.entries))}.` });
    } catch {
      setMessage({ tone: 'danger', text: 'Could not make the backup.' });
    } finally {
      setBusy(null);
    }
  };

  const pick = async () => {
    setBusy('pick');
    setMessage(null);
    try {
      const file = await pickTextFile();
      if (!file) return;
      const r = parseBackup(file.text);
      if ('error' in r) { setMessage({ tone: 'danger', text: r.error }); return; }
      const now = makeBackup(await readAll(), Date.now());
      setPending({ backup: r.backup, current: contentsText(describeBackup(now.entries)) });
    } catch {
      setMessage({ tone: 'danger', text: 'Could not open that file.' });
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy('restore');
    try {
      const plan = restorePlan(await AsyncStorage.getAllKeys(), pending.backup);
      await AsyncStorage.multiRemove(plan.remove);
      await AsyncStorage.multiSet(plan.write);
      // Every screen and store reads the restored data afresh; navigation starts at Home.
      reload();
      router.replace('/');
    } catch {
      setBusy(null);
      setMessage({ tone: 'danger', text: 'The backup could not be fully restored. Try again; if it keeps failing, your phone may be out of space.' });
    }
  };

  if (pending) {
    return (
      <Screen title="Restore a backup" back>
        <Card>
          <T v="heading">Backup from {pending.backup.createdAt ? when(pending.backup.createdAt) : 'an unknown date'}</T>
          <T style={{ marginTop: 6 }}>{contentsText(describeBackup(pending.backup.entries))}, with its settings.</T>
        </Card>
        <Notice tone="danger" text={`Restoring replaces everything on this phone with the backup. What is here now (${pending.current.toLowerCase()}) is deleted.`} />
        {connected ? (
          <>
            <Notice text="Disconnect from the car first, so nothing being recorded is saved on top of the backup." />
            <Button label="Disconnect" kind="ghost" onPress={disconnect} />
          </>
        ) : (
          <Button label="Replace with this backup" kind="danger" busy={busy === 'restore'} onPress={restore} />
        )}
        <Button label="Cancel" kind="ghost" onPress={() => setPending(null)} disabled={busy === 'restore'} />
      </Screen>
    );
  }

  return (
    <Screen title="Backup" back>
      <T v="small">
        Everything is kept on this phone only. Save a backup before you change phones or reset this one, and keep it
        somewhere safe: Google Drive, an email to yourself, a computer.
      </T>
      <Card>
        <T v="heading">Save a backup</T>
        <T v="small" style={{ marginTop: 4 }}>
          One file with your cars, trips, fill-ups, service book, code history, expenses, battery tests, data logs, alerts and settings.
        </T>
        <Button label="Save a backup" style={{ marginTop: 12 }} busy={busy === 'save'} disabled={busy != null} onPress={save} />
      </Card>
      <Card>
        <T v="heading">Restore from a backup</T>
        <T v="small" style={{ marginTop: 4 }}>
          Pick a backup file. You will see what is in it before anything is replaced.
        </T>
        <Button label="Choose a backup file" kind="ghost" style={{ marginTop: 12 }} busy={busy === 'pick'} disabled={busy != null} onPress={pick} />
      </Card>
      {message && <Notice tone={message.tone} text={message.text} />}
      <T v="small" style={{ color: C.muted }}>The backup does not include the paired adapter: pair it again on a new phone.</T>
    </Screen>
  );
}
