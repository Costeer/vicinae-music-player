import { showToast, Toast } from "@vicinae/api";
import { errorMessage } from "../lib/text.ts";

export async function showError(title: string, error: unknown): Promise<void> {
	await showToast({
		style: Toast.Style.Failure,
		title,
		message: errorMessage(error),
	});
}

/** Runs an action and shows a toast with the result. */
export async function attempt(
	failureTitle: string,
	action: () => Promise<unknown>,
): Promise<boolean> {
	try {
		const message = await action();
		if (typeof message === "string")
			await showToast({ style: Toast.Style.Success, title: message });
		return true;
	} catch (error) {
		await showError(failureTitle, error);
		return false;
	}
}
