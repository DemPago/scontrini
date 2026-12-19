import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import ExpenseForm from '../../components/ExpenseForm';

export default function EditExpenseScreen() {
  const { expenseId } = useLocalSearchParams<{ expenseId: string }>();
  return <ExpenseForm expenseId={expenseId} />;
}
