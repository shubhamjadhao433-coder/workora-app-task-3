// Daily Ticks: a list of habits to tick each day, and a screen for each habit. Two screens in a stack.
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { HabitsProvider } from './src/HabitsContext';
import HabitListScreen from './src/screens/HabitListScreen';
import HabitScreen from './src/screens/HabitScreen';

// The stack: each screen opened goes on top of the one before, and Back takes it off again.
const Stack = createNativeStackNavigator();

// Settings every screen in the stack shares: the header's colours and the page behind each screen.
const screenOptions = {
  headerStyle: { backgroundColor: '#ffffff' },
  headerTintColor: '#1b2330',
  contentStyle: { backgroundColor: '#eef1f5' },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <HabitsProvider>
        <NavigationContainer>
          <Stack.Navigator initialRouteName="Habits" screenOptions={screenOptions}>
            <Stack.Screen name="Habits" component={HabitListScreen} options={{ title: 'Daily Ticks' }} />
            <Stack.Screen name="Habit" component={HabitScreen} options={{ title: 'Habit' }} />
          </Stack.Navigator>
        </NavigationContainer>
      </HabitsProvider>
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}
