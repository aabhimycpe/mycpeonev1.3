export type SimulationPayloadBase = {
    version: number;
    type: string;
    prompt: string;
    stimulus?: string;
};
export type SimulationSlotResponse = {
    slots: Record<string, unknown>;
};
export type MatchingOption = {
    id: string;
    label: string;
};
export type MatchingPayload = {
    prompt: string;
    left: MatchingOption[];
    right: MatchingOption[];
    ui?: {
        shuffleLeft?: boolean;
        shuffleRight?: boolean;
    };
};
export type MatchingPair = {
    leftId: string;
    rightId: string;
    points?: number;
};
export type MatchingAnswerKey = {
    pairs: MatchingPair[];
    partialCredit: "proportional" | "all_or_nothing";
};
export type MatchingResponse = {
    pairs: {
        leftId: string;
        rightId: string;
    }[];
};
export type ColumnDef = {
    id: string;
    label: string;
    inputType: "text" | "number" | "select";
    options?: string[];
};
export type TableRow = {
    cells: Record<string, string | number>;
};
export type ValidationRule = {
    type: "sum_equal";
    colIds: string[];
    expected: number;
} | {
    type: "min_rows";
    n: number;
};
export type TableConstructionPayload = SimulationPayloadBase & {
    type: "table_construction";
    columns: ColumnDef[];
    contextRows?: TableRow[];
    validationRules?: ValidationRule[];
};
export type TableConstructionAnswerKey = {
    expectedRows: TableRow[];
    orderMatters: boolean;
    partialCredit: "proportional" | "all_or_nothing";
    validationRules?: ValidationRule[];
};
export type TableConstructionResponse = {
    rows: TableRow[];
};
export type FormField = {
    id: string;
    label: string;
    inputType: "number" | "text" | "select" | "date" | "checkbox";
    options?: string[];
    prefillValue?: string;
    formula?: string;
    inputSlotId?: string;
    suffix?: string;
    prefix?: string;
};
export type StructuredFormPayload = SimulationPayloadBase & {
    type: "structured_form";
    fields: FormField[];
};
export type StructuredFormAnswerKey = {
    slots: Record<string, {
        expected: string;
        points: number;
        tolerance?: number;
        comparator: "numeric" | "text";
    }>;
    partialCredit: "proportional" | "all_or_nothing";
};
export type OrderingItem = {
    id: string;
    label: string;
};
export type OrderingPayload = SimulationPayloadBase & {
    type: "ordering";
    items: OrderingItem[];
};
export type OrderingAnswerKey = {
    correctOrder: string[];
    gradingMode: "exact_position" | "adjacent_pairs" | "all_or_nothing";
    pointsPerItem: number;
};
export type OrderingResponse = {
    order: string[];
};
export type AnnotationSpan = {
    id: string;
    start: number;
    end: number;
    label?: string;
};
export type AnnotationPayload = SimulationPayloadBase & {
    type: "annotation_select";
    documentText: string;
    spans: AnnotationSpan[];
    maxSelections?: number;
    explanationRequired: boolean;
};
export type AnnotationAnswerKey = {
    targetSpanIds: string[];
    falsePositivePenalty: number;
    partialCredit: "proportional" | "all_or_nothing";
};
export type AnnotationResponse = {
    selectedSpanIds: string[];
    explanations?: Record<string, string>;
};
export type QuizQuestion = {
    itemType?: "mcq" | "matching" | (string & {});
    question: string;
    options: string[];
    correctIndex: number | null;
    skill: string;
    payload?: MatchingPayload | Record<string, unknown>;
    answerKey?: MatchingAnswerKey | Record<string, unknown>;
    gradingConfig?: Record<string, unknown>;
};
export type LabFieldSchema = {
    id: string;
    label: string;
    fieldType: "text" | "number" | "boolean" | "select" | "code" | "cli";
    options?: string[];
    editable: boolean;
    prefillValue?: string;
};
export type StatefulLabPayload = SimulationPayloadBase & {
    type: "stateful_lab";
    labType: "config_panel" | "code_fix" | "cli_steps";
    initialState: Record<string, unknown>;
    schema: LabFieldSchema[];
};
export type Assertion = {
    id: string;
    slotId: string;
    operator: "eq" | "contains" | "regex" | "not_eq";
    expected: string;
    points: number;
};
export type StatefulLabAnswerKey = {
    assertions: Assertion[];
    partialCredit: "proportional" | "all_or_nothing";
};
export type StatefulLabResponse = {
    state: Record<string, unknown>;
};
export type QuizAnswer = number | null | MatchingResponse | TableConstructionResponse | SimulationSlotResponse | OrderingResponse | AnnotationResponse | StatefulLabResponse;
export type VideoResponse = {
    questionIndex: number;
    question: string;
    objectKey: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadStatus: "pending" | "uploaded" | "failed";
    durationSeconds: number;
    transcript: string | null;
    aiScore: number | null;
    aiComment: string | null;
};
export declare const assessmentsTable: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "assessments";
    schema: undefined;
    columns: {
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: "id";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgSerial";
            data: number;
            driverParam: number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        businessId: import("drizzle-orm/pg-core").PgColumn<{
            name: "business_id";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        name: import("drizzle-orm/pg-core").PgColumn<{
            name: "name";
            tableName: "assessments";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        description: import("drizzle-orm/pg-core").PgColumn<{
            name: "description";
            tableName: "assessments";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        jobId: import("drizzle-orm/pg-core").PgColumn<{
            name: "job_id";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        industry: import("drizzle-orm/pg-core").PgColumn<{
            name: "industry";
            tableName: "assessments";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        quizEnabled: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_enabled";
            tableName: "assessments";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        quizQuestionCount: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_question_count";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        quizSource: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_source";
            tableName: "assessments";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        profileId: import("drizzle-orm/pg-core").PgColumn<{
            name: "profile_id";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        bankSelector: import("drizzle-orm/pg-core").PgColumn<{
            name: "bank_selector";
            tableName: "assessments";
            dataType: "json";
            columnType: "PgJsonb";
            data: Record<string, unknown>;
            driverParam: unknown;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            $type: Record<string, unknown>;
        }>;
        videoEnabled: import("drizzle-orm/pg-core").PgColumn<{
            name: "video_enabled";
            tableName: "assessments";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        videoQuestions: import("drizzle-orm/pg-core").PgColumn<{
            name: "video_questions";
            tableName: "assessments";
            dataType: "json";
            columnType: "PgJsonb";
            data: string[];
            driverParam: unknown;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            $type: string[];
        }>;
        passScore: import("drizzle-orm/pg-core").PgColumn<{
            name: "pass_score";
            tableName: "assessments";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isActive: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_active";
            tableName: "assessments";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "created_at";
            tableName: "assessments";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "updated_at";
            tableName: "assessments";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export declare const assessmentAttemptsTable: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "assessment_attempts";
    schema: undefined;
    columns: {
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: "id";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgSerial";
            data: number;
            driverParam: number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        businessId: import("drizzle-orm/pg-core").PgColumn<{
            name: "business_id";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        assessmentId: import("drizzle-orm/pg-core").PgColumn<{
            name: "assessment_id";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        applicationId: import("drizzle-orm/pg-core").PgColumn<{
            name: "application_id";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        candidateId: import("drizzle-orm/pg-core").PgColumn<{
            name: "candidate_id";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        status: import("drizzle-orm/pg-core").PgColumn<{
            name: "status";
            tableName: "assessment_attempts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        quizQuestions: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_questions";
            tableName: "assessment_attempts";
            dataType: "json";
            columnType: "PgJsonb";
            data: QuizQuestion[];
            driverParam: unknown;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            $type: QuizQuestion[];
        }>;
        quizAnswers: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_answers";
            tableName: "assessment_attempts";
            dataType: "json";
            columnType: "PgJsonb";
            data: QuizAnswer[];
            driverParam: unknown;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            $type: QuizAnswer[];
        }>;
        quizScore: import("drizzle-orm/pg-core").PgColumn<{
            name: "quiz_score";
            tableName: "assessment_attempts";
            dataType: "number";
            columnType: "PgInteger";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        videoResponses: import("drizzle-orm/pg-core").PgColumn<{
            name: "video_responses";
            tableName: "assessment_attempts";
            dataType: "json";
            columnType: "PgJsonb";
            data: VideoResponse[];
            driverParam: unknown;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            $type: VideoResponse[];
        }>;
        aiSummary: import("drizzle-orm/pg-core").PgColumn<{
            name: "ai_summary";
            tableName: "assessment_attempts";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        qualified: import("drizzle-orm/pg-core").PgColumn<{
            name: "qualified";
            tableName: "assessment_attempts";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        startedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "started_at";
            tableName: "assessment_attempts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        completedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "completed_at";
            tableName: "assessment_attempts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "created_at";
            tableName: "assessment_attempts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "updated_at";
            tableName: "assessment_attempts";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type Assessment = typeof assessmentsTable.$inferSelect;
export type InsertAssessment = typeof assessmentsTable.$inferInsert;
export type AssessmentAttempt = typeof assessmentAttemptsTable.$inferSelect;
export type InsertAssessmentAttempt = typeof assessmentAttemptsTable.$inferInsert;
//# sourceMappingURL=assessments.d.ts.map