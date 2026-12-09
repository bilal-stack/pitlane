import { useState } from 'react';
import { View } from 'react-native';
import { useConnection } from '../state/connection';
import { useGarage } from '../state/garage';
import { useTrips } from '../state/trips';
import { AdBanner } from '../ads/AdBanner';
import { Button, Card, Chip, Field, Notice, Row, Screen, T } from '../ui/components';
import { F } from '../ui/theme';

export default function Garage() {
  const { vehicles, currentId, add, update, remove, select } = useGarage();
  const { allTrips } = useTrips();
  const { vin, status } = useConnection();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const connectedTo = status === 'connected' ? vehicles.find((v) => v.vin === vin)?.id : undefined;

  return (
    <Screen title="Garage" back footer={<AdBanner />}>
      <T v="small">Trips and service reminders are kept per car. Plugging into a car switches to it by its VIN, and adds it the first time.</T>
      {vehicles.length === 0 && <Card><T>No cars yet. Connect to one, or add it here by name.</T></Card>}
      {vehicles.map((v) => {
        const isCurrent = v.id === currentId;
        const tripCount = allTrips.filter((t) => t.vehicleId === v.id || (!t.vehicleId && t.vin != null && t.vin === v.vin)).length;
        return (
          <Card key={v.id} tone={isCurrent ? 'selected' : undefined}>
            {editing === v.id ? (
              <View style={{ gap: 10 }}>
                <Field label="Name" value={editName} onChange={setEditName} />
                <Row>
                  <Button label="Save" small onPress={() => { if (editName.trim()) update(v.id, { name: editName.trim() }); setEditing(null); }} />
                  <Button label="Cancel" small kind="ghost" onPress={() => setEditing(null)} />
                </Row>
              </View>
            ) : (
              <>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T style={{ fontFamily: F.semibold, flex: 1 }} numberOfLines={1}>{v.name}</T>
                  {connectedTo === v.id ? <Chip label="Connected" tone="ok" dot /> : isCurrent ? <Chip label="Selected" tone="accent" /> : null}
                </Row>
                <T v="small" style={{ fontFamily: F.mono, marginTop: 4 }}>{v.vin ?? 'VIN read on first connection'}</T>
                <T v="small">{tripCount} trip{tripCount === 1 ? '' : 's'}</T>
                {confirmRemove === v.id ? (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    <T v="small">Remove {v.name} from the garage? Its trips and service book stay on the phone, and come back if you connect to it again.</T>
                    <Row>
                      <Button label="Remove" small kind="danger" onPress={() => { remove(v.id); setConfirmRemove(null); }} />
                      <Button label="Keep" small kind="ghost" onPress={() => setConfirmRemove(null)} />
                    </Row>
                  </View>
                ) : (
                  <Row style={{ marginTop: 10 }}>
                    {!isCurrent && <Button label="Use this car" small onPress={() => select(v.id)} />}
                    <Button label="Rename" small kind="ghost" onPress={() => { setEditName(v.name); setEditing(v.id); }} />
                    <Button label="Remove" small kind="dangerGhost" onPress={() => setConfirmRemove(v.id)} />
                  </Row>
                )}
              </>
            )}
          </Card>
        );
      })}
      {connectedTo && connectedTo !== currentId && <Notice text="You are connected to a different car than the one selected. New trips are saved to the selected car." />}
      <T v="label" style={{ marginTop: 8 }}>Add a car</T>
      <Field label="Name" value={newName} onChange={setNewName} placeholder="e.g. Golf, or Work van" />
      <Button label="Add" kind="ghost" disabled={!newName.trim()} onPress={() => { add(newName); setNewName(''); }} />
    </Screen>
  );
}
