import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, LinearTransition } from 'react-native-reanimated';

import { C, R, S } from '@/constants/theme';
import type { EmergencyContact, UserProfile } from '@/services/types';

import { Field, Segmented } from './ui';

export function PersonalFields({ p, set }: { p: UserProfile; set: (patch: Partial<UserProfile>) => void }) {
  return (
    <View style={{ gap: S.lg }}>
      <Field label="Full name" icon="person-outline" value={p.name} onChangeText={(name) => set({ name })} placeholder="e.g. Asha Kumar" />
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <View style={{ flex: 1 }}><Field label="Age" value={p.age} onChangeText={(age) => set({ age: age.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="72" /></View>
        <View style={{ flex: 1 }}><Field label="Height (cm)" value={p.heightCm} onChangeText={(heightCm) => set({ heightCm: heightCm.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" placeholder="160" /></View>
        <View style={{ flex: 1 }}><Field label="Weight (kg)" value={p.weightKg} onChangeText={(weightKg) => set({ weightKg: weightKg.replace(/[^\d.]/g, '') })} keyboardType="decimal-pad" placeholder="60" /></View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>Gender</Text>
        <Segmented value={p.gender || 'na'} onChange={(gender) => set({ gender })}
          options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }, { value: 'na', label: 'Skip' }]} />
      </View>
      <Field label="Your phone number" icon="call-outline" value={p.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" placeholder="+91 98765 43210" />
      <Field label="Medical notes (shared in alerts)" icon="medkit-outline" value={p.conditions} onChangeText={(conditions) => set({ conditions })} placeholder="e.g. diabetic, uses a walker" multiline />
    </View>
  );
}

const emptyContact = (): EmergencyContact => ({ name: '', relation: '', email: '', phone: '' });

export function validateContacts(contacts: EmergencyContact[]): string | null {
  if (!contacts.length) return 'Add at least one emergency contact.';
  for (const [i, c] of contacts.entries()) {
    if (!c.name.trim()) return `Contact ${i + 1}: name is required.`;
    if (!c.email.trim() && !c.phone.trim()) return `Contact ${i + 1}: add an email or phone number.`;
    if (c.email && !/^\S+@\S+\.\S+$/.test(c.email.trim())) return `Contact ${i + 1}: email looks invalid.`;
  }
  return null;
}

export function ContactsEditor({ contacts, onChange }: { contacts: EmergencyContact[]; onChange: (c: EmergencyContact[]) => void }) {
  const update = (i: number, patch: Partial<EmergencyContact>) =>
    onChange(contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <View style={{ gap: S.lg }}>
      {contacts.map((c, i) => (
        <Animated.View key={i} entering={FadeInDown} exiting={FadeOutUp} layout={LinearTransition}
          style={{ gap: S.md, padding: S.md, borderRadius: R.md, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: C.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: C.text, fontWeight: '700' }}>Contact {i + 1}</Text>
            <Pressable hitSlop={10} onPress={() => onChange(contacts.filter((_, j) => j !== i))}>
              <Ionicons name="trash-outline" size={18} color={C.danger} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: S.md }}>
            <View style={{ flex: 3 }}><Field label="Name" value={c.name} onChangeText={(name) => update(i, { name })} placeholder="Ravi Kumar" /></View>
            <View style={{ flex: 2 }}><Field label="Relation" value={c.relation} onChangeText={(relation) => update(i, { relation })} placeholder="Son" /></View>
          </View>
          <Field label="Email" icon="mail-outline" value={c.email} onChangeText={(email) => update(i, { email })} autoCapitalize="none" keyboardType="email-address" placeholder="ravi@example.com" />
          <Field label="Phone (for SMS)" icon="call-outline" value={c.phone} onChangeText={(phone) => update(i, { phone })} keyboardType="phone-pad" placeholder="+91 98765 43210" />
        </Animated.View>
      ))}
      {contacts.length < 3 && (
        <Pressable onPress={() => onChange([...contacts, emptyContact()])}
          style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: S.lg, borderRadius: R.md, borderWidth: 1, borderStyle: 'dashed', borderColor: C.teal }}>
          <Ionicons name="add-circle-outline" size={20} color={C.teal} />
          <Text style={{ color: C.teal, fontWeight: '700' }}>Add emergency contact</Text>
        </Pressable>
      )}
    </View>
  );
}
