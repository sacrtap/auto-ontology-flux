// SPDX-FileCopyrightText: Copyright (c) 2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import type enMessages from '../en';
import account from './account';
import analysis from './analysis';
import analytics from './analytics';
import apiErrors from './apiErrors';
import auth from './auth';
import chat from './chat';
import common from './common';
import data from './data';
import discovery from './discovery';
import exploration from './exploration';
import metadata from './metadata';
import settings from './settings';
import terms from './terms';

const messages: typeof enMessages = {
	...account,
	...analysis,
	...analytics,
	...apiErrors,
	...auth,
	...chat,
	...common,
	...data,
	...discovery,
	...exploration,
	...metadata,
	...settings,
	...terms,
};

export default messages;
