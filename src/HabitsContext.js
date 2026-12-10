// One list of habits for the whole app, kept here in one piece of state and shared with both screens through
// React context. Each screen calls useHabits() and gets the same list and the same ways to change it, so a
// tick on one screen shows on the other at once, and only a habit's id has to travel between them.
// Done for you: read it, then use useHabits() in the screens.
import { createContext, useContext, useState } from 'react';

import { addHabit, dayKey, renameHabit, toggleDone } from './logic/habits';
import { sampleHabits } from './logic/sample';
import { orTodo } from './todo';

const HabitsContext = createContext(null);

function newId() {
  return `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function HabitsProvider({ children }) {
  const today = orTodo(dayKey, new Date());        // like '2026-12-08', or { todo } until TODO 1 is written
  const ready = typeof today === 'string';
  // changed is null until the first change. Until then the app shows the made-up habits in sample.js.
  const [changed, setHabits] = useState(null);
  const habits = changed ?? (ready ? sampleHabits(today) : []);
  const [note, setNote] = useState('');

  // Runs a function from src/logic/habits.js on the list. Until it is written, its TODO line becomes the note.
  function run(fn, ...args) {
    const result = orTodo(fn, habits, ...args);
    if (result.todo) setNote(result.todo);
    return result;
  }

  const value = {
    habits,
    today: ready ? today : '',
    note: ready ? note : today.todo,
    // add and rename give back '' when the change is made, or a message for the person.
    add(name) {
      const result = run(addHabit, name, newId());
      if (result.todo) return '';
      if (!result.error) setHabits(result.habits);
      return result.error;
    },
    rename(id, name) {
      const result = run(renameHabit, id, name);
      if (result.todo) return '';
      if (!result.error) setHabits(result.habits);
      return result.error;
    },
    toggle(id) {
      if (!ready) return;
      const result = run(toggleDone, id, today);
      if (!result.todo) setHabits(result);
    },
  };
  return <HabitsContext.Provider value={value}>{children}</HabitsContext.Provider>;
}

// useHabits(): { habits, today, note, add, rename, toggle }, for any screen or part inside HabitsProvider.
export function useHabits() {
  const value = useContext(HabitsContext);
  if (!value) throw new Error('useHabits() works only inside <HabitsProvider>, as App.js sets it up');
  return value;
}
