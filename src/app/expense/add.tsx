import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import ExpenseForm from '../../components/ExpenseForm';

export default function AddExpenseScreen() {
  const { tripId, photoUri } = useLocalSearchParams<{ tripId?: string; photoUri?: string }>();
  return <ExpenseForm tripId={tripId} photoUri={photoUri} />;
}
