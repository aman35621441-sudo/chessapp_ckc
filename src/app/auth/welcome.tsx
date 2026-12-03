import { Redirect } from 'expo-router';
import React from 'react';

export default function WelcomeRedirectScreen() {
  return <Redirect href="/auth/sign-in" />;
}
