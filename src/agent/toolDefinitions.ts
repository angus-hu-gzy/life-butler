/**
 * 导出给 OpenAI 兼容 /chat/completions 的 19 个 Tool JSON Schema 定义
 */
export const OPENAI_TOOL_DEFINITIONS: Array<Record<string, unknown>> = [
  {
    type: 'function',
    function: {
      name: 'list_reminders',
      description: '查询用户的日程提醒列表',
      parameters: {
        type: 'object',
        properties: {
          range: { type: 'string', enum: ['today', 'upcoming', 'overdue', 'all'] },
          limit: { type: 'integer', minimum: 1, maximum: 50 },
        },
        required: ['range'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_reminder',
      description:
        '创建日程提醒。triggerAt 必须使用 YYYY-MM-DDTHH:mm:ss+08:00 本地 ISO 格式；level 默认为 normal（自动执行可撤销），用户明确要求强提醒或闹钟时才设为 strong（先弹确认卡片）',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          triggerAt: { type: 'string', description: '本地 ISO 时间，如 2026-12-29T09:00:00+08:00' },
          level: { type: 'string', enum: ['normal', 'strong'], description: '默认 normal' },
          note: { type: 'string' },
          recurrence: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['none', 'daily', 'weekdays', 'weekly', 'monthly'] },
              weekdays: { type: 'array', items: { type: 'integer' } },
              monthDay: { type: 'integer' },
            },
          },
        },
        required: ['title', 'triggerAt'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_reminder',
      description: '修改已有提醒（高风险操作，必须先经用户确认）',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          patch: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              triggerAt: { type: 'string' },
              level: { type: 'string', enum: ['normal', 'strong'] },
              status: { type: 'string', enum: ['pending', 'snoozed', 'done', 'missed'] },
              note: { type: 'string' },
            },
          },
        },
        required: ['id', 'patch'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_reminder',
      description: '删除已有提醒（高风险操作，必须先经用户确认）',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_study_plans',
      description: '读取学习目标、阶段里程碑与每日任务',
      parameters: {
        type: 'object',
        properties: {
          includeCompleted: { type: 'boolean' },
          dateRange: {
            type: 'object',
            properties: { from: { type: 'string' }, to: { type: 'string' } },
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_study_plan',
      description: '提出完整的学习目标/阶段/每日任务草案（先弹预览确认卡片再写入）',
      parameters: {
        type: 'object',
        properties: {
          goal: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              targetDate: { type: 'string' },
              dailyMinutes: { type: 'integer' },
            },
            required: ['title'],
          },
          milestones: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                targetDate: { type: 'string' },
                tasks: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      title: { type: 'string' },
                      scheduledDate: { type: 'string' },
                      estimatedMinutes: { type: 'integer' },
                      createReminderTime: { type: 'string', description: '可选 HH:mm' },
                    },
                    required: ['title', 'scheduledDate'],
                  },
                },
              },
              required: ['title', 'tasks'],
            },
          },
        },
        required: ['goal', 'milestones'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_study_task',
      description: '向已有学习目标新增单条每日任务',
      parameters: {
        type: 'object',
        properties: {
          goalId: { type: 'string' },
          milestoneId: { type: 'string' },
          title: { type: 'string' },
          scheduledDate: { type: 'string' },
          estimatedMinutes: { type: 'integer' },
          note: { type: 'string' },
        },
        required: ['goalId', 'title', 'scheduledDate'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'reschedule_study_tasks',
      description: '批量顺延或重排学习任务，可选同步更新关联提醒（高风险，先确认）',
      parameters: {
        type: 'object',
        properties: {
          changes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                taskId: { type: 'string' },
                newScheduledDate: { type: 'string' },
                newEstimatedMinutes: { type: 'integer' },
                syncReminder: { type: 'boolean' },
              },
              required: ['taskId', 'newScheduledDate'],
            },
          },
          reason: { type: 'string' },
        },
        required: ['changes'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_study_task_status',
      description: '更新学习任务状态（单条仅改状态自动执行；多条或改日期/阶段先确认）',
      parameters: {
        type: 'object',
        properties: {
          taskIds: { type: 'array', items: { type: 'string' } },
          status: { type: 'string', enum: ['todo', 'done', 'postponed'] },
          scheduledDate: { type: 'string' },
          milestoneId: { type: 'string' },
        },
        required: ['taskIds'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_memos',
      description: '按关键词或标签搜索本地备忘录（含图片 OCR 文字）',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          limit: { type: 'integer' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_memo',
      description: '新建文本或清单备忘录（自动执行可撤销）',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          content: { type: 'string' },
          mode: { type: 'string', enum: ['text', 'checklist', 'mixed'] },
          checklist: {
            type: 'array',
            items: {
              type: 'object',
              properties: { text: { type: 'string' }, checked: { type: 'boolean' } },
              required: ['text'],
            },
          },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_memo',
      description: '修改已有备忘录（高风险，先确认）',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          patch: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              content: { type: 'string' },
              tags: { type: 'array', items: { type: 'string' } },
              pinned: { type: 'boolean' },
              archived: { type: 'boolean' },
            },
          },
        },
        required: ['id', 'patch'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_memo',
      description: '删除已有备忘录（高风险，先确认）',
      parameters: {
        type: 'object',
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'log_mood',
      description: '记录用户情绪打卡（1=疲惫/焦虑，2=低落，3=平稳，4=不错，5=很好）',
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string' },
          score: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          tags: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
        },
        required: ['score'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_memories',
      description: '查看透明记忆库中的用户画像与偏好',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['profile', 'preference', 'study_context', 'emotional_pattern'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description: '保存一条非破坏性长期记忆（受设置页开关控制）',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['profile', 'preference', 'study_context', 'emotional_pattern'] },
          content: { type: 'string' },
        },
        required: ['category', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_or_delete_memory',
      description: '修改或删除记忆库条目（高风险，先确认）',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          action: { type: 'string', enum: ['update', 'delete'] },
          newContent: { type: 'string' },
          newCategory: { type: 'string', enum: ['profile', 'preference', 'study_context', 'emotional_pattern'] },
        },
        required: ['id', 'action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_daily_review',
      description: '保存晚间复盘三问及可选五维状态',
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string' },
          qHighlight: { type: 'string' },
          qBlocker: { type: 'string' },
          qNextFocus: { type: 'string' },
          freeNote: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'recommend_micro_action',
      description: '当用户疲惫、眼酸、颈肩紧绷或焦虑时，从本地中式轻养生与通用放松库推荐 3~5 分钟微行动并附 3 步透明推理',
      parameters: {
        type: 'object',
        properties: {
          contextTag: { type: 'string', enum: ['eye', 'neck', 'anxiety', 'sleep', 'fatigue'] },
          availableMinutes: { type: 'integer' },
        },
        required: ['contextTag'],
      },
    },
  },
];
