import React, { createRef, type ComponentRef, type ReactElement } from 'react';
import { View } from 'react-native';
import { Mdi } from '../src';

const viewRef = createRef<ComponentRef<typeof View>>();

export const iconWithViewRef: ReactElement = <Mdi name="home" ref={viewRef} />;
