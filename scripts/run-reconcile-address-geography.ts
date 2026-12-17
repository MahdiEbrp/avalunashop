import { reconcileAddressGeography } from './reconcile-address-geography'

async function run() {
   try {
      await reconcileAddressGeography()
   } catch (error) {
      console.error(error)
      process.exitCode = 1
   }
}
void run()
